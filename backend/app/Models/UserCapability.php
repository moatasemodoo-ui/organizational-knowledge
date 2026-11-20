<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One grantable capability on top of a user's base role. */
class UserCapability extends Model
{
    protected $fillable = [
        'user_id',
        'capability',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
