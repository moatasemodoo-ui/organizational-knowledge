<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An in-system notification (Module 9). In-system only — no email
 * exists in this system. Created by NotificationService; read state is
 * per user (a row belongs to exactly one recipient).
 */
class Notification extends Model
{
    public const TYPE_DOCUMENT_FOR_REVIEW = 'document_for_review';
    public const TYPE_DOCUMENT_APPROVED = 'document_approved';
    public const TYPE_DOCUMENT_REJECTED = 'document_rejected';
    public const TYPE_REVIEW_ESCALATED = 'review_escalated';
    public const TYPE_HANDOVER_RECEIVED = 'handover_received';

    protected $fillable = [
        'user_id', 'type', 'title', 'body', 'data', 'read_at',
    ];

    protected function casts(): array
    {
        return [
            'data' => 'array',
            'read_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isRead(): bool
    {
        return $this->read_at !== null;
    }
}
