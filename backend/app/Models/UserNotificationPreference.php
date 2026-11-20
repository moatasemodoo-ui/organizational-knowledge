<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One user's mute flag for one notification type (Module 9). Only
 * mutable types are honoured — NotificationService never checks this
 * table for the two mandatory types (review, handover).
 */
class UserNotificationPreference extends Model
{
    protected $fillable = ['user_id', 'type', 'muted'];

    protected function casts(): array
    {
        return ['muted' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
