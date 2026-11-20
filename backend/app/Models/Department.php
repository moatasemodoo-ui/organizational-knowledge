<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A department in the organization tree. Membership in a department
 * includes its ACTIVE sub-departments automatically. Archiving a
 * department (archived_at set) keeps its content readable — read-only —
 * for people who had access before; it is never deleted.
 */
class Department extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'parent_id',
        'archived_at',
    ];

    protected function casts(): array
    {
        return [
            'archived_at' => 'datetime',
        ];
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Department::class, 'parent_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function isArchived(): bool
    {
        return $this->archived_at !== null;
    }

    /** Direct children that are not archived. */
    public function activeChildren(): HasMany
    {
        return $this->children()->whereNull('archived_at');
    }

    /**
     * IDs of all ACTIVE descendant departments (any depth). Archived
     * branches are pruned: an archived department's children are not
     * reachable through it.
     */
    public function activeDescendantIds(): array
    {
        $ids = [];
        $queue = $this->activeChildren()->pluck('id')->all();

        while ($queue !== []) {
            $id = array_shift($queue);
            $ids[] = $id;
            $childIds = static::where('parent_id', $id)
                ->whereNull('archived_at')
                ->pluck('id')
                ->all();
            array_push($queue, ...$childIds);
        }

        return $ids;
    }

    /** Nested tree array for GET /departments (children nested, archived flagged). */
    public function toTreeArray(): array
    {
        $children = $this->children()
            ->orderBy('name')
            ->get()
            ->map(fn (Department $child) => $child->toTreeArray())
            ->all();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'parent_id' => $this->parent_id,
            'archived_at' => $this->archived_at?->toISOString(),
            'children' => $children,
        ];
    }
}
