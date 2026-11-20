<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A note (Module 2). Content is TipTap JSON (the editor source);
 * plain_text is derived from it for Phase 4 search. The title is unique
 * per department — case-insensitive, including aliases (old titles).
 * Links [[Title]] are stored as noteLink nodes carrying the target
 * note's immutable id, so they survive renames.
 */
class Note extends Model
{
    use HasFactory;

    protected $fillable = [
        'title', 'department_id', 'project_id', 'owner_id',
        'confidentiality_level', 'content', 'plain_text', 'trashed_at',
    ];

    protected function casts(): array
    {
        return [
            'content' => 'array',
            'trashed_at' => 'datetime',
        ];
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(NoteVersion::class)->orderBy('version_number');
    }

    public function drafts(): HasMany
    {
        return $this->hasMany(NoteDraft::class);
    }

    public function myDraft(int $userId): HasOne
    {
        return $this->hasOne(NoteDraft::class)->where('user_id', $userId);
    }

    public function aliases(): HasMany
    {
        return $this->hasMany(NoteAlias::class);
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'note_tag');
    }

    public function links(): HasMany
    {
        return $this->hasMany(NoteLink::class);
    }

    public function isTrashed(): bool
    {
        return $this->trashed_at !== null;
    }
}
