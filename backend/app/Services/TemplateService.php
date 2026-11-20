<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Template;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Template definitions are DATA: fields + a TipTap JSON structure.
 * Only the 4 approved placeholders may appear ({date} {user}
 * {department} {title}) plus field references ({field:name}).
 * Editing stores the previous definition as a version row first, so a
 * template's history is complete and old notes are never affected.
 */
class TemplateService
{
    public function __construct(private DocumentContentService $content)
    {
    }

    /** @throws ValidationException when the structure uses a placeholder that is not allowed. */
    public function assertPlaceholdersAllowed(array $structure, array $fields): void
    {
        $json = json_encode($structure) ?: '';
        preg_match_all('/\{([a-zA-Z0-9_:]+)\}/', $json, $matches);

        $fieldNames = array_column($fields, 'name');
        foreach ($matches[1] as $token) {
            if (in_array($token, Template::PLACEHOLDERS, true)) {
                continue;
            }
            if (str_starts_with($token, 'field:') && in_array(substr($token, 6), $fieldNames, true)) {
                continue;
            }
            throw ValidationException::withMessages([
                'structure' => ["Placeholder {{$token}} is not allowed."],
            ]);
        }
    }

    public function create(User $user, array $data): Template
    {
        $this->assertPlaceholdersAllowed($data['structure'], $data['fields']);

        return Template::create([
            'key' => $data['key'],
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'fields' => $data['fields'],
            'structure' => $data['structure'],
            'version' => 1,
            'status' => Template::STATUS_ACTIVE,
            'created_by' => $user->id,
        ]);
    }

    public function update(User $user, Template $template, array $data): Template
    {
        $fields = $data['fields'] ?? $template->fields;
        $structure = $data['structure'] ?? $template->structure;
        $this->assertPlaceholdersAllowed($structure, $fields);

        // Snapshot the CURRENT definition before changing it.
        $template->versions()->create([
            'version' => $template->version,
            'name' => $template->name,
            'description' => $template->description,
            'fields' => $template->fields,
            'structure' => $template->structure,
            'changed_by' => $user->id,
        ]);

        $template->update([
            'name' => $data['name'] ?? $template->name,
            'description' => $data['description'] ?? $template->description,
            'fields' => $fields,
            'structure' => $structure,
            'version' => $template->version + 1,
        ]);

        return $template->fresh();
    }

    /**
     * Build a note document from a template: the field-form values plus
     * the 4 placeholders are substituted into the structure. The created
     * note is fully independent of the template afterwards.
     *
     * @return array{title: string, content: array}
     */
    public function instantiate(User $user, Template $template, array $fieldValues, array $meta): array
    {
        $department = Department::find($meta['department_id']);

        $values = [
            '{date}' => now()->toDateString(),
            '{user}' => $user->full_name,
            '{department}' => $department?->name ?? '',
            '{title}' => $meta['title'],
        ];
        foreach ($template->fields as $field) {
            $name = $field['name'];
            $values['{field:'.$name.'}'] = isset($fieldValues[$name]) ? (string) $fieldValues[$name] : '';
        }

        return [
            'title' => $meta['title'],
            'content' => $this->content->replacePlaceholders($template->structure, $values),
        ];
    }
}
