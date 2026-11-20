<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<StoredFile> */
class StoredFileFactory extends Factory
{
    protected $model = StoredFile::class;

    public function definition(): array
    {
        return [
            'original_name' => fake()->word().'.txt',
            'stored_name' => (string) Str::uuid().'.txt',
            'disk' => 'local',
            'folder_path' => '',
            'department_id' => Department::factory(),
            'project_id' => null,
            'owner_id' => User::factory(),
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'category' => 'other',
            'size' => 12,
            'mime_type' => 'text/plain',
            'extension' => 'txt',
            'state' => StoredFile::STATE_AVAILABLE,
            'preview_class' => StoredFile::PREVIEW_CLASS_PREVIEW,
        ];
    }
}
