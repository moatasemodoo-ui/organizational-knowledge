<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Edit a DRAFT document: title and/or TipTap content. */
class UpdateDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // AuthorizationService::can() runs in the controller.
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'string', 'max:255'],
            'content' => ['sometimes', 'array'],
        ];
    }
}
