<?php

declare(strict_types = 1);

namespace App\Exceptions;

use Exception;

final class InvalidStorageParentException extends Exception
{
    public static function createsCycle(): self
    {
        return new self('The selected parent would create a cycle.');
    }

    public static function outsideFamily(): self
    {
        return new self('The selected parent does not belong to your family.');
    }
}
