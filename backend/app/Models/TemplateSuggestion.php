<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A template suggested by any user; reviewed by KM / Admin. */
class TemplateSuggestion extends Model
{
    protected $fillable = ['user_id', 'name', 'description', 'fields', 'status'];

    protected function casts(): array
    {
        return ['fields' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
