<?php

declare(strict_types = 1);

namespace App\Exceptions;

use Exception;

final class InvalidCredentialsException extends Exception
{
    public static function forLogin(): self
    {
        return new self('The provided credentials are incorrect.');
    }
}
