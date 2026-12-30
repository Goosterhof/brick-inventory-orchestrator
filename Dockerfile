# syntax=docker/dockerfile:1.7
#
# Production image: backend serves frontend.
#
# Multi-stage build:
#   1. Build the Vue `families` app with Vite → frontend/dist/families/
#   2. Install Composer dependencies for the backend (no-dev, no-scripts)
#   3. Assemble a FrankenPHP-based runtime image with the backend code and
#      vendor/, then overlay the frontend's dist on top of backend/public/.
#
# FrankenPHP serves /var/www/html/public via its embedded Caddy server:
# static files (index.html, assets/*) hit the file system directly; routes
# under /api/* flow through Laravel; any other route falls through to
# Laravel's Route::fallback() defined in backend/routes/web.php, which
# returns the SPA's index.html so Vue Router takes over client-side.

ARG NODE_VERSION=24.22.1

# ============================================================
# Stage 1 — Frontend build
# ============================================================
FROM node:${NODE_VERSION}-alpine AS frontend-builder

WORKDIR /frontend

# Cache npm deps separately from source.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --prefer-offline

COPY frontend/ ./

# Vite inlines import.meta.env.* into the bundle at build time. Default to
# /api so the SPA talks to the same origin in production. Override via
# `--build-arg VITE_API_BASE_URL=...` if a different host is desired.
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# Build both shipping apps. families goes to backend/public/, admin goes to
# backend/public/admin/ (the admin script already passes --base=/admin/ so
# Vite emits the right asset URLs and Vue Router picks up BASE_URL).
RUN npm run build:families && npm run build:admin

# ============================================================
# Stage 2 — Composer install (no scripts, no dev)
# ============================================================
FROM composer:2 AS composer-deps

WORKDIR /app

COPY backend/composer.json backend/composer.lock ./
# `composer:2` is Alpine with a minimal PHP — ext-pcntl is not loaded.
# The vendor tree itself is platform-independent (composer just verifies
# requirements at install time), and the final stage below
# does install pcntl, so it's safe to skip the platform check here.
RUN composer install \
    --no-scripts \
    --no-autoloader \
    --no-dev \
    --prefer-dist \
    --no-progress \
    --no-interaction \
    --ignore-platform-req=ext-pcntl

# ============================================================
# Stage 3 — Final runtime image
# ============================================================
# PHP and FrankenPHP together: the web service and the queue worker run the same
# PHP. The tag names no PHP patch, because Dependabot follows a tag only within
# the same suffix; a new patch reaches us as a new digest.
FROM dunglas/frankenphp:1.14.3-php8.5-trixie@sha256:844173728f930a0d5ce86a2b75255b32966b57842f2a302c63fa2c13db687ffb

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates curl git unzip \
        libpq-dev libzip-dev libpng-dev libjpeg62-turbo-dev libfreetype6-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install pdo pdo_pgsql pcntl zip gd \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# The image lets this binary bind ports below 1024. We listen on 8000 or
# Railway's PORT, and with that file capability the binary doesn't start at all
# on a host that withholds it.
RUN setcap -r /usr/local/bin/frankenphp

# The image's own check asks Caddy's admin API, which the queue worker doesn't run.
HEALTHCHECK NONE

# One ini for two runtimes: the web service's embedded PHP and the queue
# worker's command-line PHP both read conf.d.
# post_max_size holds 5 screenshots of 3 MB plus the form; upload_max_filesize
# holds the 10 MB brick photo. zend.exception_ignore_args and
# fatal_error_backtraces keep call arguments and traces out of PHP's errors.
# The build fails if either runtime misses a value (WR-2851).
RUN printf '%s\n' \
        'memory_limit = 512M' \
        'display_errors = Off' \
        'display_startup_errors = Off' \
        'log_errors = On' \
        'expose_php = Off' \
        'upload_max_filesize = 10M' \
        'post_max_size = 20M' \
        'zend.exception_ignore_args = 1' \
        'fatal_error_backtraces = 0' \
        > /usr/local/etc/php/conf.d/zz-bio.ini \
    && ASSERT='foreach (["memory_limit" => "512M", "display_errors" => "", "display_startup_errors" => "", "log_errors" => "1", "expose_php" => "", "upload_max_filesize" => "10M", "post_max_size" => "20M", "zend.exception_ignore_args" => "1", "fatal_error_backtraces" => "0"] as $k => $v) { if (ini_get($k) !== $v) { fwrite(STDERR, PHP_BINARY." $k=".var_export(ini_get($k), true)."\n"); exit(1); } }' \
    && /usr/local/bin/frankenphp php-cli -r "$ASSERT" \
    && php -r "$ASSERT"

# Composer at runtime for deploy-step artisan commands.
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

COPY backend/ ./
COPY --from=composer-deps /app/vendor ./vendor

# Overlay the frontend dists onto Laravel's public/. families lives at the
# root (index.html + assets/*); admin lives in a subdirectory (admin/index.html
# + admin/assets/*). backend's public/ already has index.php, .htaccess,
# favicon.ico, robots.txt. The dists coexist — FrankenPHP serves static
# files first and falls through to index.php (Laravel) for everything else.
COPY --from=frontend-builder /frontend/dist/families/ ./public/
COPY --from=frontend-builder /frontend/dist/admin/ ./public/admin/

RUN composer dump-autoload --optimize --no-dev

# Pre-install the FrankenPHP worker shim that Octane requires at runtime.
# Otherwise `octane:start` lazily copies it from the vendor stub on first
# launch, which can hide failures behind silent retries. Copying it here
# makes the build self-contained and the runtime startup deterministic.
RUN cp vendor/laravel/octane/src/Commands/stubs/frankenphp-worker.php public/frankenphp-worker.php

EXPOSE 8000

# config:cache / view:cache need APP_KEY at runtime; route:cache can't
# serialize the closure in routes/web.php (swap to a controller when route
# caching matters). Both groups are deferred to the deploy step.
CMD ["php", "artisan", "octane:start", "--server=frankenphp", "--host=0.0.0.0", "--port=8000"]
