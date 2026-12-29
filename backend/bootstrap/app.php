<?php

declare(strict_types = 1);

use App\Exceptions\BrickognizeApiException;
use App\Exceptions\ImportAlreadyInProgressException;
use App\Exceptions\InvalidApiResponseException;
use App\Exceptions\InvalidCredentialsException;
use App\Exceptions\InvalidStorageParentException;
use App\Exceptions\MissingRebrickableTokenException;
use App\Exceptions\NotFamilyHeadException;
use App\Exceptions\RebrickableApiException;
use App\Exceptions\SetNotFoundException;
use App\Http\Middleware\EnsureFamilyOwnership;
use App\Http\Middleware\SetCacheHeaders;
use App\Http\Middleware\SetEtagHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use ScriptDevelopment\KendoErrorTracker\ErrorTracker;
use ScriptDevelopment\KendoReportTool\Exceptions\ReportSubmissionException;

return Application::configure(basePath: \dirname(__DIR__))
    ->withRouting(
        web: __DIR__ . '/../routes/web.php',
        api: __DIR__ . '/../routes/api.php',
        commands: __DIR__ . '/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function(Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->preventRequestForgery(except: [
            'api/*',
        ]);
        $middleware->alias([
            'family.ownership' => EnsureFamilyOwnership::class,
            'cache.headers' => SetCacheHeaders::class,
            'etag' => SetEtagHeaders::class,
        ]);
    })
    ->withExceptions(function(Exceptions $exceptions): void {
        // Rendered domain control-flow signals (the 4xx mappings below) are not
        // telemetry — keep them out of Kendo. External-fault exceptions
        // (RebrickableApiException, BrickognizeApiException,
        // InvalidApiResponseException) stay reported: genuine upstream failures
        // are exactly what error tracking is for.
        $exceptions->dontReport([
            SetNotFoundException::class,
            MissingRebrickableTokenException::class,
            NotFamilyHeadException::class,
            ImportAlreadyInProgressException::class,
            InvalidStorageParentException::class,
            InvalidCredentialsException::class,
        ]);

        $exceptions->report(function(\Throwable $e): void {
            resolve(ErrorTracker::class)->report($e);
        });

        $exceptions->render(fn(SetNotFoundException $setNotFoundException, Request $request): JsonResponse => response()->json(['error' => 'Set not found'], 404));

        $exceptions->render(fn(MissingRebrickableTokenException $missingRebrickableTokenException, Request $request): JsonResponse => response()->json(['error' => 'Rebrickable user token not configured'], 400));

        $exceptions->render(fn(NotFamilyHeadException $notFamilyHeadException, Request $request): JsonResponse => response()->json(['error' => 'Only the family head can perform this action'], 403));

        $exceptions->render(function(RebrickableApiException $rebrickableApiException, Request $request): JsonResponse {
            $message = match ($rebrickableApiException->statusCode) {
                401 => 'Invalid API key',
                default => 'Failed to fetch set data',
            };
            $status = match ($rebrickableApiException->statusCode) {
                404 => 404,
                default => 502,
            };

            return response()->json(['error' => $message], $status);
        });

        $exceptions->render(fn(BrickognizeApiException $brickognizeApiException, Request $request): JsonResponse => response()->json(['error' => 'Failed to identify brick'], 502));

        $exceptions->render(fn(InvalidApiResponseException $invalidApiResponseException, Request $request): JsonResponse => response()->json(['error' => 'Unexpected response from external API'], 502));

        $exceptions->render(fn(ImportAlreadyInProgressException $importAlreadyInProgressException, Request $request): JsonResponse => response()->json(['error' => 'An import is already in progress for this family'], 409));

        $exceptions->render(fn(InvalidStorageParentException $invalidStorageParentException, Request $request): JsonResponse => response()->json([
            'message' => $invalidStorageParentException->getMessage(),
            'errors' => ['parent_id' => [$invalidStorageParentException->getMessage()]],
        ], 422));

        $exceptions->render(fn(InvalidCredentialsException $invalidCredentialsException, Request $request): JsonResponse => response()->json([
            'message' => $invalidCredentialsException->getMessage(),
            'errors' => ['email' => [$invalidCredentialsException->getMessage()]],
        ], 422));

        $exceptions->render(fn(ReportSubmissionException $reportSubmissionException, Request $request): JsonResponse => response()->json(['error' => 'Failed to send feedback'], 502));
    })->create();
