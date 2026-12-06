<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:255',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (trim((string) $value) === '') {
                        $fail('Project name must contain at least one non-whitespace character.');
                    }
                },
            ],
            'description' => ['nullable', 'string', 'max:2000'],
            'department_id' => ['sometimes', 'required', 'integer', 'exists:departments,id'],
            'owner_id' => ['sometimes', 'required', 'integer', 'exists:users,id'],
            'confidentiality_level' => ['sometimes', 'in:public,internal,confidential'],
        ];
    }
}
