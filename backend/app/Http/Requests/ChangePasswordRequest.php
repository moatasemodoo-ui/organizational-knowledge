<?php

namespace App\Http\Requests;

use App\Services\SettingsService;
use Illuminate\Foundation\Http\FormRequest;

class ChangePasswordRequest extends FormRequest
{
    public function rules(): array
    {
        // The minimum length is an admin setting (Module 11), default 8.
        $min = app(SettingsService::class)->getInt('password_min_length');

        return [
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string', 'min:'.$min],
        ];
    }
}
