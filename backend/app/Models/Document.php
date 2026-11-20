<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A Managed Document (Module 6) — the formal counterpart of a note.
 *
 * Lifecycle (4 states only): draft → in_review → approved → archived.
 * Created by promoting a note (content = snapshot of the note's current
 * saved version). Approved documents are never edited directly: a new
 * version is a NEW Document row chained by supersedes_id, and approving
 * it archives the superseded row automatically.
 */
class Document extends Model
{
    use HasFactory;

    public const STATUS_DRAFT = 'draft';
    public const STATUS_IN_REVIEW = 'in_review';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_ARCHIVED = 'archived';

    public const STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_IN_REVIEW,
        self::STATUS_APPROVED,
        self::STATUS_ARCHIVED,
    ];

    protected $fillable = [
        'note_id', 'title', 'author_id', 'department_id', 'project_id',
        'confidentiality_level', 'status', 'version_number', 'supersedes_id',
        'content', 'plain_text', 'claimed_by', 'claimed_at', 'submitted_at',
        'decided_by', 'decided_at', 'rejection_reason', 'escalated_at',
    ];

    protected function casts(): array
    {
        return [
            'content' => 'array',
            'claimed_at' => 'datetime',
            'submitted_at' => 'datetime',
            'decided_at' => 'datetime',
            'escalated_at' => 'datetime',
        ];
    }

    public function note(): BelongsTo
    {
        return $this->belongsTo(Note::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function claimer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'claimed_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    /** The previous lifecycle version this document replaces (v1 for a v2). */
    public function supersedes(): BelongsTo
    {
        return $this->belongsTo(Document::class, 'supersedes_id');
    }

    /** The next lifecycle version, when one exists (v2 for a v1). */
    public function successor(): HasOne
    {
        return $this->hasOne(Document::class, 'supersedes_id');
    }

    public function isDraft(): bool
    {
        return $this->status === self::STATUS_DRAFT;
    }

    public function isInReview(): bool
    {
        return $this->status === self::STATUS_IN_REVIEW;
    }

    public function isApproved(): bool
    {
        return $this->status === self::STATUS_APPROVED;
    }

    public function isArchived(): bool
    {
        return $this->status === self::STATUS_ARCHIVED;
    }

    public function isClaimed(): bool
    {
        return $this->claimed_by !== null;
    }

    /** Whole days the document has been waiting in review (0 when not in review). */
    public function daysWaiting(): int
    {
        if (! $this->isInReview() || $this->submitted_at === null) {
            return 0;
        }

        return (int) $this->submitted_at->startOfDay()->diffInDays(now()->startOfDay());
    }

    /**
     * The full version lineage containing this document, oldest first:
     * walks up the supersedes chain to v1, then down the successors.
     *
     * @return array<int, Document>
     */
    public function lineage(): array
    {
        $root = $this;
        $guard = 0;
        while ($root->supersedes_id !== null && $guard++ < 100) {
            $parent = static::find($root->supersedes_id);
            if ($parent === null) {
                break;
            }
            $root = $parent;
        }

        $chain = [];
        $current = $root;
        $guard = 0;
        while ($current !== null && $guard++ < 100) {
            $chain[] = $current;
            $current = $current->successor()->first();
        }

        return $chain;
    }
}
