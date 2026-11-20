<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A previous title of a note, kept so old [[links]] and titles resolve. */
class NoteAlias extends Model
{
    protected $fillable = ['note_id', 'title'];

    public function note(): BelongsTo
    {
        return $this->belongsTo(Note::class);
    }
}
