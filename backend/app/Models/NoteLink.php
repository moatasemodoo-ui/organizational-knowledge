<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A [[link]] from one note to another, by immutable note id. */
class NoteLink extends Model
{
    protected $fillable = ['note_id', 'target_note_id'];

    public function note(): BelongsTo
    {
        return $this->belongsTo(Note::class);
    }

    public function target(): BelongsTo
    {
        return $this->belongsTo(Note::class, 'target_note_id');
    }
}
