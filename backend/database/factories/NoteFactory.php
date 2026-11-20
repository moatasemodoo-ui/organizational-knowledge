<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\Note;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Note> */
class NoteFactory extends Factory
{
    protected $model = Note::class;

    public function definition(): array
    {
        return [
            'title' => fake()->unique()->sentence(3),
            'department_id' => Department::factory(),
            'project_id' => null,
            'owner_id' => User::factory(),
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'content' => [
                'type' => 'doc',
                'content' => [
                    ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'محتوى تجريبي']]],
                ],
            ],
            'plain_text' => 'محتوى تجريبي',
        ];
    }
}
