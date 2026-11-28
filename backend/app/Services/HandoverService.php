<?php

namespace App\Services;

use App\Models\ClearanceUpgradeRequest;
use App\Models\Document;
use App\Models\HandoverTransfer;
use App\Models\Note;
use App\Models\NoteVersion;
use App\Models\Notification;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Handover = ownership transfer ONLY (Module 5). No package entity:
 * the Knowledge Manager opens one list of everything a departing user
 * owns — notes, files (per file; a folder is expanded file-by-file),
 * documents, projects — picks a successor (one for all, with optional
 * per-item overrides), and confirms.
 *
 * THE PER-ITEM RULE (hard, never relaxed): an item transfers only when
 * the recipient is authorized for it — the recipient's department scope
 * must include the item's department AND the recipient's clearance must
 * be >= the item's confidentiality level. A level is never downgraded,
 * nothing is ever forced. Blocked items stay with the departing user;
 * their reasons are shown to the manager only, and the recipient never
 * sees a blocked item anywhere.
 *
 * "Keep it with me temporarily" needs no special flow: the manager is
 * simply the successor for those items (and must pass the same rule).
 */
class HandoverService
{
    public function __construct(
        private AuditService $audit,
        private NotificationService $notifications,
    ) {
    }

    /**
     * Everything the user owns, as one flat list. This same list drives
     * the handover screen, the preview/execute plan, and the
     * account-block guard (a user who still owns anything here cannot
     * be disabled before the handover).
     *
     * @return array<int, array{item_type: string, item_id: int, title: string, department_id: int, department_name: ?string, confidentiality_level: ?string, meta: array}>
     */
    public function itemsFor(User $departing): array
    {
        $items = [];

        $notes = Note::with('department')
            ->where('owner_id', $departing->id)
            ->whereNull('trashed_at')
            ->orderBy('title')
            ->get();
        foreach ($notes as $note) {
            $items[] = [
                'item_type' => HandoverTransfer::TYPE_NOTE,
                'item_id' => $note->id,
                'title' => $note->title,
                'department_id' => $note->department_id,
                'department_name' => $note->department?->name,
                'confidentiality_level' => $note->confidentiality_level,
                'meta' => [],
            ];
        }

        // Files are checked PER FILE — a folder never transfers as a
        // blanket grant; each file carries its own level.
        $files = StoredFile::with('department')
            ->where('owner_id', $departing->id)
            ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
            ->orderBy('folder_path')
            ->orderBy('original_name')
            ->get();
        foreach ($files as $file) {
            $items[] = [
                'item_type' => HandoverTransfer::TYPE_FILE,
                'item_id' => $file->id,
                'title' => $file->original_name,
                'department_id' => $file->department_id,
                'department_name' => $file->department?->name,
                'confidentiality_level' => $file->confidentiality_level,
                'meta' => ['folder_path' => $file->folder_path, 'state' => $file->state],
            ];
        }

        $documents = Document::with('department')
            ->where('author_id', $departing->id)
            ->orderBy('title')
            ->get();
        foreach ($documents as $document) {
            $items[] = [
                'item_type' => HandoverTransfer::TYPE_DOCUMENT,
                'item_id' => $document->id,
                'title' => $document->title,
                'department_id' => $document->department_id,
                'department_name' => $document->department?->name,
                'confidentiality_level' => $document->confidentiality_level,
                'meta' => ['status' => $document->status, 'version_number' => $document->version_number],
            ];
        }

        $projects = Project::with('department')
            ->where('owner_id', $departing->id)
            ->orderBy('name')
            ->get();
        foreach ($projects as $project) {
            $items[] = [
                'item_type' => HandoverTransfer::TYPE_PROJECT,
                'item_id' => $project->id,
                'title' => $project->name,
                'department_id' => $project->department_id,
                'department_name' => $project->department?->name,
                // Projects carry no confidentiality level — only the
                // department half of the rule applies to them.
                'confidentiality_level' => null,
                'meta' => ['archived' => $project->isArchived()],
            ];
        }

        return $items;
    }

    /** How many items the user still owns (the account-block guard). */
    public function ownedItemsCount(User $user): int
    {
        return Note::where('owner_id', $user->id)->whereNull('trashed_at')->count()
            + StoredFile::where('owner_id', $user->id)
                ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])->count()
            + Document::where('author_id', $user->id)->count()
            + Project::where('owner_id', $user->id)->count();
    }

    /**
     * May this recipient receive this item? The per-item rule — see the
     * class docblock. Department scope is the same membership rule as
     * everywhere else (own department + active sub-departments).
     */
    public function canReceive(User $recipient, array $item, User $departing): ?string
    {
        if ((int) $recipient->id === (int) $departing->id) {
            return 'المستلم هو نفس الموظف المغادر.';
        }

        if ($recipient->status !== User::STATUS_ACTIVE) {
            return 'حساب المستلم غير نشط حاليًا.';
        }

        if (! in_array((int) $item['department_id'], $recipient->accessibleDepartmentIds(), true)) {
            return 'المستلم ليس عضوًا في قسم هذا العنصر.';
        }

        $level = $item['confidentiality_level'] ?? null;
        if ($level !== null) {
            $rank = User::CLEARANCE_RANK[$level] ?? null;
            if ($rank === null || $recipient->clearanceRank() < $rank) {
                return 'مستوى تصريح المستلم أقل من مستوى سرية هذا العنصر.';
            }
        }

        return null; // null = the transfer may proceed
    }

    /** Machine-readable block category for KH-03.4 UI resolutions. */
    public function blockCode(User $recipient, array $item, User $departing): ?string
    {
        if ((int) $recipient->id === (int) $departing->id) {
            return 'self';
        }
        if ($recipient->status !== User::STATUS_ACTIVE) {
            return 'inactive';
        }
        if (! in_array((int) $item['department_id'], $recipient->accessibleDepartmentIds(), true)) {
            return 'department';
        }
        $level = $item['confidentiality_level'] ?? null;
        if ($level !== null) {
            $rank = User::CLEARANCE_RANK[$level] ?? null;
            if ($rank === null || $recipient->clearanceRank() < $rank) {
                return 'clearance';
            }
        }

        return null;
    }

    /**
     * Resolve the plan WITHOUT changing anything (the dry-run preview
     * and the execute step share this exact code, so what the manager
     * previews is what happens).
     *
     * @param  array<int, array{item_type: string, item_id: int, successor_id: int}>  $overrides
     * @return array{transferred: array, blocked: array}
     */
    public function plan(User $departing, int $defaultSuccessorId, array $overrides = []): array
    {
        $overrideMap = [];
        foreach ($overrides as $override) {
            $overrideMap[$override['item_type'].':'.$override['item_id']] = (int) $override['successor_id'];
        }

        $successors = [];
        $resolve = function (int $id) use (&$successors): ?User {
            return $successors[$id] ??= User::with('department')->find($id);
        };

        $transferred = [];
        $blocked = [];
        foreach ($this->itemsFor($departing) as $item) {
            $successorId = $overrideMap[$item['item_type'].':'.$item['item_id']] ?? $defaultSuccessorId;
            $successor = $resolve($successorId);

            $reason = $successor === null
                ? 'المستلم غير موجود.'
                : $this->canReceive($successor, $item, $departing);
            $reasonCode = $successor === null
                ? 'not_found'
                : $this->blockCode($successor, $item, $departing);

            $entry = array_merge($item, [
                'successor_id' => $successorId,
                'successor_name' => $successor?->full_name,
            ]);

            if ($reason === null) {
                $transferred[] = $entry;
            } else {
                // Reasons are for the manager's eyes only: this plan is
                // returned solely from the manager-only endpoints.
                $blocked[] = array_merge($entry, [
                    'reason' => $reason,
                    'reason_code' => $reasonCode,
                ]);
            }
        }

        return ['transferred' => $transferred, 'blocked' => $blocked];
    }

    /**
     * Execute the plan: ownership changes per item, an audit row per
     * item, a transfer record per item, and ONE handover_received
     * notification per successor summarizing what arrived.
     *
     * @param  array<int, array{item_type: string, item_id: int, successor_id: int}>  $overrides
     * @return array{transferred: array, blocked: array}
     */
    public function execute(User $manager, User $departing, int $defaultSuccessorId, array $overrides = [], ?Request $request = null): array
    {
        $plan = $this->plan($departing, $defaultSuccessorId, $overrides);

        DB::transaction(function () use ($manager, $departing, $plan, $request) {
            $perSuccessor = [];

            foreach ($plan['transferred'] as $entry) {
                $this->transferOwnership($entry, (int) $entry['successor_id']);

                // Clear any prior temporary custody flag when transferring onward.
                HandoverTransfer::where('to_user_id', $departing->id)
                    ->where('item_type', $entry['item_type'])
                    ->where('item_id', $entry['item_id'])
                    ->where('is_temporary', true)
                    ->update(['is_temporary' => false]);

                HandoverTransfer::create([
                    'from_user_id' => $departing->id,
                    'to_user_id' => $entry['successor_id'],
                    'transferred_by' => $manager->id,
                    'item_type' => $entry['item_type'],
                    'item_id' => $entry['item_id'],
                    'item_title' => $entry['title'],
                ]);

                $this->audit->record($manager, 'ownership_transferred', $entry['item_type'], $entry['item_id'], [
                    'title' => $entry['title'],
                    'from_user_id' => $departing->id,
                    'to_user_id' => $entry['successor_id'],
                ], $request);

                $perSuccessor[$entry['successor_id']] = ($perSuccessor[$entry['successor_id']] ?? 0) + 1;
            }

            foreach ($perSuccessor as $successorId => $count) {
                $successor = User::find($successorId);
                if ($successor !== null) {
                    $this->notifications->notify(
                        $successor,
                        Notification::TYPE_HANDOVER_RECEIVED,
                        'استلمت عناصر من تسليم',
                        'نُقلت إليك '.$count.' من العناصر من '.$departing->full_name.' ضمن عملية تسليم.',
                        ['from_user_id' => $departing->id, 'count' => $count],
                    );
                }
            }
        });

        return $plan;
    }

    /**
     * Ranked successor suggestions for the handover screen.
     *
     * Ranking: how many of the departing user's items the candidate may
     * receive (the per-item rule) first, then same-department, then
     * "recent collaborator". Collaboration data is thin in v1, so the
     * collaborator signal is approximated by recorded work together:
     * documents of the departing user the candidate decided on, plus
     * note versions the candidate saved on the departing user's notes.
     *
     * @return array<int, array<string, mixed>>
     */
    public function suggest(User $departing): array
    {
        $items = $this->itemsFor($departing);
        $total = count($items);

        $candidates = User::where('status', User::STATUS_ACTIVE)
            ->where('id', '!=', $departing->id)
            ->with(['capabilities', 'department'])
            ->get();

        $ranked = [];
        foreach ($candidates as $candidate) {
            $transferable = 0;
            foreach ($items as $item) {
                if ($this->canReceive($candidate, $item, $departing) === null) {
                    $transferable++;
                }
            }
            if ($total > 0 && $transferable === 0) {
                continue; // could receive nothing — not a suggestion
            }

            $collaboration = Document::where('author_id', $departing->id)
                    ->where('decided_by', $candidate->id)->count()
                + NoteVersion::where('created_by', $candidate->id)
                    ->whereHas('note', fn ($q) => $q->where('owner_id', $departing->id))->count();

            $sameDepartment = (int) $candidate->department_id === (int) $departing->department_id;

            $ranked[] = [
                'user_id' => $candidate->id,
                'full_name' => $candidate->full_name,
                'username' => $candidate->username,
                'role' => $candidate->role,
                'clearance' => $candidate->clearance,
                'department_id' => $candidate->department_id,
                'department_name' => $candidate->department?->name,
                'same_department' => $sameDepartment,
                'transferable_count' => $transferable,
                'blocked_count' => $total - $transferable,
                'collaborator_actions' => $collaboration,
                'score' => $transferable * 10 + ($sameDepartment ? 5 : 0) + min($collaboration, 5),
            ];
        }

        usort($ranked, fn ($a, $b) => $b['score'] <=> $a['score']);

        return array_slice($ranked, 0, 10);
    }

    private function transferOwnership(array $entry, int $successorId): void
    {
        match ($entry['item_type']) {
            HandoverTransfer::TYPE_NOTE => Note::whereKey($entry['item_id'])->update(['owner_id' => $successorId]),
            HandoverTransfer::TYPE_FILE => StoredFile::whereKey($entry['item_id'])->update(['owner_id' => $successorId]),
            HandoverTransfer::TYPE_DOCUMENT => Document::whereKey($entry['item_id'])->update(['author_id' => $successorId]),
            HandoverTransfer::TYPE_PROJECT => Project::whereKey($entry['item_id'])->update(['owner_id' => $successorId]),
            default => null,
        };

        // Phase 4: the author/owner shown in search follows the item.
        if (in_array($entry['item_type'], [HandoverTransfer::TYPE_NOTE, HandoverTransfer::TYPE_FILE, HandoverTransfer::TYPE_DOCUMENT], true)) {
            \App\Jobs\SyncSearchIndexJob::dispatch($entry['item_type'], (int) $entry['item_id']);
        }
    }

    /**
     * KH-03.4(b): request a Confidentiality Clearance upgrade for a successor
     * so blocked confidential/internal items remain untransferred until an admin approves.
     */
    public function requestClearanceUpgrade(User $manager, array $data, ?Request $request = null): ClearanceUpgradeRequest
    {
        $departing = User::findOrFail((int) $data['from_user_id']);
        $successor = User::findOrFail((int) $data['successor_id']);

        $item = collect($this->itemsFor($departing))->first(
            fn ($row) => $row['item_type'] === $data['item_type'] && (int) $row['item_id'] === (int) $data['item_id'],
        );
        if ($item === null) {
            abort(404, 'Item not found in departing user handover list.');
        }

        $required = $item['confidentiality_level'] ?? User::CLEARANCE_INTERNAL;
        if ($successor->clearanceRank() >= (User::CLEARANCE_RANK[$required] ?? 0)) {
            abort(422, 'Successor already holds sufficient confidentiality clearance.');
        }

        $existing = ClearanceUpgradeRequest::where('successor_id', $successor->id)
            ->where('item_type', $item['item_type'])
            ->where('item_id', $item['item_id'])
            ->where('status', ClearanceUpgradeRequest::STATUS_PENDING)
            ->first();
        if ($existing !== null) {
            return $existing->load(['successor', 'departingUser', 'requester']);
        }

        $upgrade = ClearanceUpgradeRequest::create([
            'departing_user_id' => $departing->id,
            'successor_id' => $successor->id,
            'requested_by' => $manager->id,
            'item_type' => $item['item_type'],
            'item_id' => $item['item_id'],
            'item_title' => $item['title'],
            'required_clearance' => $required,
            'status' => ClearanceUpgradeRequest::STATUS_PENDING,
            'reason' => isset($data['reason']) && trim((string) $data['reason']) !== '' ? trim((string) $data['reason']) : null,
        ]);

        $this->audit->record($manager, 'handover.clearance_upgrade_requested', $item['item_type'], $item['item_id'], [
            'departing_user_id' => $departing->id,
            'successor_id' => $successor->id,
            'required_clearance' => $required,
            'request_id' => $upgrade->id,
        ], $request);

        return $upgrade->load(['successor', 'departingUser', 'requester']);
    }

    /**
     * KH-03.4(c) & KH-03.5: transfer blocked items temporarily to the Knowledge Manager
     * (subject to the same per-item authorization check), keeping them tagged in custody.
     *
     * @param  array<int, array{item_type: string, item_id: int}>  $requestedItems
     * @return array{transferred: array, blocked: array}
     */
    public function keepTemporarily(User $manager, User $departing, array $requestedItems, ?Request $request = null): array
    {
        $allItems = collect($this->itemsFor($departing));
        $transferred = [];
        $blocked = [];

        DB::transaction(function () use ($manager, $departing, $requestedItems, $allItems, $request, &$transferred, &$blocked) {
            foreach ($requestedItems as $req) {
                $item = $allItems->first(
                    fn ($row) => $row['item_type'] === $req['item_type'] && (int) $row['item_id'] === (int) $req['item_id'],
                );
                if ($item === null) {
                    continue;
                }

                $reason = $this->canReceive($manager, $item, $departing);
                if ($reason !== null) {
                    $blocked[] = array_merge($item, [
                        'reason' => $reason,
                        'reason_code' => $this->blockCode($manager, $item, $departing),
                    ]);
                    continue;
                }

                $this->transferOwnership($item, $manager->id);

                HandoverTransfer::create([
                    'from_user_id' => $departing->id,
                    'to_user_id' => $manager->id,
                    'transferred_by' => $manager->id,
                    'item_type' => $item['item_type'],
                    'item_id' => $item['item_id'],
                    'item_title' => $item['title'],
                    'is_temporary' => true,
                ]);

                $this->audit->record($manager, 'handover.kept_temporarily', $item['item_type'], $item['item_id'], [
                    'title' => $item['title'],
                    'from_user_id' => $departing->id,
                    'custodian_id' => $manager->id,
                ], $request);

                $transferred[] = array_merge($item, [
                    'successor_id' => $manager->id,
                    'successor_name' => $manager->full_name,
                ]);
            }
        });

        return ['transferred' => $transferred, 'blocked' => $blocked];
    }

    /** Items currently held in temporary custody by this Knowledge Manager (KH-03.5). */
    public function temporaryCustodyFor(User $manager): array
    {
        $custodyKeys = HandoverTransfer::where('to_user_id', $manager->id)
            ->where('is_temporary', true)
            ->get()
            ->map(fn ($t) => $t->item_type.':'.$t->item_id)
            ->unique()
            ->values()
            ->all();

        if ($custodyKeys === []) {
            return [];
        }

        return collect($this->itemsFor($manager))
            ->filter(fn ($item) => in_array($item['item_type'].':'.$item['item_id'], $custodyKeys, true))
            ->values()
            ->all();
    }
}
