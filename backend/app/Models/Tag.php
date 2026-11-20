<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/** Tags are labels only — they never grant or deny access. */
class Tag extends Model
{
    protected $fillable = ['name'];

    public function notes(): BelongsToMany
    {
        return $this->belongsToMany(Note::class, 'note_tag');
    }
}
