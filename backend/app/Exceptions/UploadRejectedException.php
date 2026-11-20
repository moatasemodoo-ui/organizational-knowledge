<?php

namespace App\Exceptions;

use Exception;

/**
 * An upload was refused with a plain, user-safe reason (blocked type,
 * virus found, too large). No quarantine, no technical detail.
 */
class UploadRejectedException extends Exception
{
    public function __construct(string $message, public string $errorCode = 'upload_rejected')
    {
        parent::__construct($message);
    }
}
