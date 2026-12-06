<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One transferred item of a handover (Module 5). Written by
 * HandoverService next to the per-item audit row. Blocked items never
 * get a row here — they stay with the departing user, invisibly to the
 * intended recipient.
 */
class HandoverTransfer extends Model
{
    public const TYPE_NOTE = 'note';
    public const TYPE_FILE = 'file';
    public const TYPE_DOCUMENT = 'document';
    public const TYPE_PROJECT = 'project';

    protected $fillable = [
        'from_user_id', 'to_user_id', 'transferred_by',
        'item_type', 'item_id', 'item_title', 'is_temporary',
    ];

    protected function casts(): array
    {
        return ['is_temporary' => 'boolean'];
    }

    public function fromUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'from_user_id');
    }

    public function toUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'to_user_id');
    }

    public function transferredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'transferred_by');
    }
}
