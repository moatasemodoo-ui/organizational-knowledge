<?php

namespace Database\Factories;

use App\Models\Template;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Template> */
class TemplateFactory extends Factory
{
    protected $model = Template::class;

    public function definition(): array
    {
        $name = fake()->unique()->words(2, true);

        return [
            'key' => Str::slug($name).'-'.fake()->unique()->numberBetween(1, 99999),
            'name' => $name,
            'description' => fake()->sentence(),
            'fields' => [
                ['name' => 'body', 'label' => 'المحتوى', 'type' => 'textarea', 'required' => true],
            ],
            'structure' => [
                'type' => 'doc',
                'content' => [
                    ['type' => 'heading', 'attrs' => ['level' => 1], 'content' => [['type' => 'text', 'text' => '{title}']]],
                    ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => '{field:body}']]],
                ],
            ],
            'version' => 1,
            'status' => Template::STATUS_ACTIVE,
        ];
    }
}
