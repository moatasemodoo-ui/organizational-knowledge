<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One historical definition of a template (created on every edit). */
class TemplateVersion extends Model
{
    protected $fillable = [
        'template_id', 'version', 'name', 'description',
        'fields', 'structure', 'changed_by',
    ];

    protected function casts(): array
    {
        return [
            'fields' => 'array',
            'structure' => 'array',
        ];
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(Template::class);
    }
}
