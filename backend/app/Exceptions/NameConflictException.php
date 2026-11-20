<?php

namespace App\Exceptions;

use Exception;

/**
 * A file with the same name already exists in the folder and the client
 * did not say what to do (replace / keep both / cancel). The API answers
 * 409 so the UI can ask — it never silently overwrites.
 */
class NameConflictException extends Exception
{
    public function __construct(public int $existingFileId, string $message = 'A file with this name already exists in this folder.')
    {
        parent::__construct($message);
    }
}
