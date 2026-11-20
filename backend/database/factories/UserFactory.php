<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** Test factory. Password is `password123` unless overridden. */
class UserFactory extends Factory
{
    protected $model = User::class;

    public function definition(): array
    {
        return [
            'username' => (string) $this->faker->unique()->numberBetween(10000, 99999),
            'full_name' => $this->faker->name(),
            'phone' => $this->faker->phoneNumber(),
            'password' => 'password123',
            'role' => User::ROLE_CONTRIBUTOR,
            'clearance' => User::CLEARANCE_INTERNAL,
            'department_id' => Department::factory(),
            'status' => User::STATUS_ACTIVE,
            'must_change_password' => false,
        ];
    }

    public function admin(): static
    {
        return $this->state(fn () => ['role' => User::ROLE_ADMIN, 'clearance' => User::CLEARANCE_CONFIDENTIAL]);
    }

    public function knowledgeManager(): static
    {
        return $this->state(fn () => ['role' => User::ROLE_KNOWLEDGE_MANAGER]);
    }

    public function viewer(): static
    {
        return $this->state(fn () => ['role' => User::ROLE_VIEWER, 'clearance' => User::CLEARANCE_PUBLIC]);
    }
}
