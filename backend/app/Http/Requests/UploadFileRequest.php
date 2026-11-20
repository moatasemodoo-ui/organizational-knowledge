<?php

namespace App\Http\Requests;

use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UploadFileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        // Max size is an admin setting (Module 11); its default comes
        // from config (FILES_MAX_MB, default 100 MB).
        $maxKb = app(SettingsService::class)->getInt('files_max_mb') * 1024;

        return [
            'file' => ['required', 'file', "max:{$maxKb}"],
            'original_name' => ['nullable', 'string', 'max:255'],
            'folder_path' => ['nullable', 'string', 'max:1000'],
            'department_id' => ['required', 'integer', 'exists:departments,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'confidentiality_level' => ['nullable', Rule::in(array_keys(User::CLEARANCE_RANK))],
            'category' => ['nullable', Rule::in(config('files.categories'))],
            'conflict' => ['nullable', Rule::in(['replace', 'keep_both', 'cancel'])],
        ];
    }
}
