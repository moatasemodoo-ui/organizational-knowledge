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
    public const TYPE_PASSWORD_RESET_REQUESTED = 'password_reset_requested';
    public const TYPE_PROJECT_ARCHIVED = 'project_archived';

    /**
     * The complete in-system type list (Module 9, NT-01): the six
     * approved types — review, approved, rejected, handover,
     * password-reset waiting, project archived — plus review_escalated,
     * the escalation companion of document_for_review added in Phase 3
     * (a document waiting 7+ days escalates to the managers).
     */
    public const TYPES = [
        self::TYPE_DOCUMENT_FOR_REVIEW,
        self::TYPE_DOCUMENT_APPROVED,
        self::TYPE_DOCUMENT_REJECTED,
        self::TYPE_REVIEW_ESCALATED,
        self::TYPE_HANDOVER_RECEIVED,
        self::TYPE_PASSWORD_RESET_REQUESTED,
        self::TYPE_PROJECT_ARCHIVED,
    ];

    /**
     * Mandatory types: they can NEVER be muted (NT-02) — a reviewer must
     * always learn a document waits for them, and a successor must
     * always learn they received a handover. (The requirements name
     * review + handover as the mandatory pair; the archived-project
     * notice rides on project_archived as a mutable type.)
     */
    public const MANDATORY_TYPES = [
        self::TYPE_DOCUMENT_FOR_REVIEW,
        self::TYPE_HANDOVER_RECEIVED,
    ];

    public static function isMandatory(string $type): bool
    {
        return in_array($type, self::MANDATORY_TYPES, true);
    }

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
