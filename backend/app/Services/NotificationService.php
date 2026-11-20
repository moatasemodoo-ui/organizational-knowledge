<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Creates in-system notifications (Module 9, minimal for Phase 3).
 * In-system ONLY — this system has no email at all. Titles and bodies
 * are plain Arabic (the product language); the API also returns the
 * machine `type` so clients can localize if they wish.
 *
 * Phase 3 types: document_for_review, document_approved,
 * document_rejected, review_escalated, handover_received.
 */
class NotificationService
{
    public function notify(User $user, string $type, string $title, ?string $body = null, array $data = []): Notification
    {
        return Notification::create([
            'user_id' => $user->id,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'data' => $data === [] ? null : $data,
        ]);
    }

    /** @param  iterable<User>  $users */
    public function notifyMany(iterable $users, string $type, string $title, ?string $body = null, array $data = []): void
    {
        foreach ($users as $user) {
            $this->notify($user, $type, $title, $body, $data);
        }
    }

    /** The user's notifications, newest first. @return Collection<int, Notification> */
    public function forUser(User $user, int $limit = 100): Collection
    {
        return Notification::where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit($limit)
            ->get();
    }

    public function unreadCount(User $user): int
    {
        return Notification::where('user_id', $user->id)->whereNull('read_at')->count();
    }

    public function markRead(User $user, Notification $notification): void
    {
        if ((int) $notification->user_id === (int) $user->id && $notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }
    }

    public function markAllRead(User $user): void
    {
        Notification::where('user_id', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }
}
