<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'role' => ['sometimes', 'required', Rule::in(User::ROLES)],
            'capabilities' => ['sometimes', 'array'],
            'capabilities.*' => [Rule::in(User::CAPABILITIES)],
            'clearance' => ['sometimes', 'required', Rule::in([
                User::CLEARANCE_PUBLIC,
                User::CLEARANCE_INTERNAL,
                User::CLEARANCE_CONFIDENTIAL,
            ])],
        ];
    }
}
