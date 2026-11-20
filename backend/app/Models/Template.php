<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A note template: a database definition (fields + output structure),
 * never code. `fields` is a list of {name, label, type, required};
 * `structure` is a TipTap JSON document that may contain only the
 * placeholders {date} {user} {department} {title} and field references
 * written as {field:<name>}.
 */
class Template extends Model
{
    use HasFactory;

    public const STATUS_ACTIVE = 'active';
    public const STATUS_RETIRED = 'retired';

    /** The only placeholders allowed in a template definition. */
    public const PLACEHOLDERS = ['date', 'user', 'department', 'title'];

    public const FIELD_TYPES = ['text', 'textarea', 'date', 'number', 'select'];

    protected $fillable = [
        'key', 'name', 'description', 'fields', 'structure',
        'version', 'status', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'fields' => 'array',
            'structure' => 'array',
        ];
    }

    public function versions(): HasMany
    {
        return $this->hasMany(TemplateVersion::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function isRetired(): bool
    {
        return $this->status === self::STATUS_RETIRED;
    }
}
