<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A saved version of a note. Created ONLY on explicit save-version,
 * promotion, or restore — never by the autosave. Restoring a version
 * creates a NEW version (non-destructive).
 */
class NoteVersion extends Model
{
    protected $fillable = [
        'note_id', 'version_number', 'title', 'content',
        'plain_text', 'change_note', 'created_by',
    ];

    protected function casts(): array
    {
        return ['content' => 'array'];
    }

    public function note(): BelongsTo
    {
        return $this->belongsTo(Note::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
