<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\Document;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** Test factory for Managed Documents (Module 6). */
class DocumentFactory extends Factory
{
    protected $model = Document::class;

    public function definition(): array
    {
        return [
            'title' => $this->faker->sentence(3),
            'author_id' => User::factory(),
            'department_id' => Department::factory(),
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'status' => Document::STATUS_DRAFT,
            'version_number' => 1,
            'content' => ['type' => 'doc', 'content' => [
                ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'محتوى المستند']]],
            ]],
            'plain_text' => 'محتوى المستند',
        ];
    }

    public function inReview(): static
    {
        return $this->state(fn () => [
            'status' => Document::STATUS_IN_REVIEW,
            'submitted_at' => now(),
        ]);
    }

    public function approved(): static
    {
        return $this->state(fn () => [
            'status' => Document::STATUS_APPROVED,
            'submitted_at' => now()->subDays(2),
            'decided_at' => now()->subDay(),
        ]);
    }
}
