<?php

namespace App\Exceptions;

use Exception;

/**
 * A workflow action was refused with a machine code + a plain,
 * user-safe message (Arabic guidance included where the user must act
 * on it — e.g. no eligible reviewer). Controllers turn this into the
 * JSON error shape {code, message, ...extra} with the HTTP status.
 */
class WorkflowException extends Exception
{
    /**
     * @param  array<string, mixed>  $extra  Extra JSON fields (e.g. solutions).
     */
    public function __construct(
        string $message,
        public string $errorCode,
        public int $status = 422,
        public array $extra = [],
    ) {
        parent::__construct($message);
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return array_merge([
            'code' => $this->errorCode,
            'message' => $this->getMessage(),
        ], $this->extra);
    }
}
