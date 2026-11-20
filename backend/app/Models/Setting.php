<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One admin-managed setting row (Module 11). The value is stored as a
 * plain string; SettingsService owns the defaults, casting and the
 * section grouping. Nothing else should read this table directly.
 */
class Setting extends Model
{
    protected $fillable = ['key', 'value', 'updated_by'];

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
