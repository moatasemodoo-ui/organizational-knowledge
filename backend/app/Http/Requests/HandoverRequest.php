<?php

namespace App\Http\Requests;

use App\Models\HandoverTransfer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Handover preview / execute body: the departing user, one default
 * successor for everything, and optional per-item overrides
 * ("تعيين الكل" = just the default; overrides redirect single items).
 */
class HandoverRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // AuthorizationService::can() runs in the controller.
    }

    public function rules(): array
    {
        return [
            'from_user_id' => ['required', 'integer', 'exists:users,id'],
            'successor_id' => ['required', 'integer', 'exists:users,id'],
            'overrides' => ['nullable', 'array'],
            'overrides.*.item_type' => ['required', Rule::in([
                HandoverTransfer::TYPE_NOTE,
                HandoverTransfer::TYPE_FILE,
                HandoverTransfer::TYPE_DOCUMENT,
                HandoverTransfer::TYPE_PROJECT,
            ])],
            'overrides.*.item_id' => ['required', 'integer'],
            'overrides.*.successor_id' => ['required', 'integer', 'exists:users,id'],
        ];
    }
}
