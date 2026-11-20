<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SubmitResetRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'username' => ['required', 'string'],
            'full_name' => ['required', 'string'],
            'phone' => ['required', 'string'],
        ];
    }
}
