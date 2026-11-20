<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Rejecting a document REQUIRES the written reason: the document goes
 * back to its author as a draft, and the author must be told why.
 */
class RejectDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // AuthorizationService::can() runs in the controller.
    }

    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return [
            'reason.required' => 'سبب الإعادة مطلوب: لا يمكن إعادة المستند إلى مؤلفه دون سبب مكتوب.',
        ];
    }
}
