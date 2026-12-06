<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CreateAccountRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'username' => ['required', 'string', 'max:255', Rule::unique('users', 'username')],
            'full_name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:50'],
            'role' => ['required', 'string', Rule::in(User::ROLES)],
            'capabilities' => ['sometimes', 'array'],
            'capabilities.*' => ['string', Rule::in(User::CAPABILITIES)],
            'department_id' => ['required', 'integer', Rule::exists('departments', 'id')->whereNull('archived_at')],
            'clearance' => ['required', 'string', Rule::in(array_keys(User::CLEARANCE_RANK))],
        ];
    }
}
