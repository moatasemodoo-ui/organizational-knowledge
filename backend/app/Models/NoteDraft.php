<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The smart-autosave draft: exactly ONE row per (note, user), upserted.
 * Drafts are never versions, never audited, never indexed for search.
 */
class NoteDraft extends Model
{
    protected $fillable = ['note_id', 'user_id', 'content', 'plain_text'];

    protected function casts(): array
    {
        return ['content' => 'array'];
    }

    public function note(): BelongsTo
    {
        return $this->belongsTo(Note::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
