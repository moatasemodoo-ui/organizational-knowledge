<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\User;
use App\Models\UserNotificationPreference;
use Illuminate\Support\Collection;

/**
 * Creates in-system notifications (Module 9).
 * In-system ONLY — this system has no email at all. Titles and bodies
 * are plain Arabic (the product language); the API also returns the
 * machine `type` so clients can localize if they wish.
 *
 * Phase 5 completes the centre: before creating a notification the
 * service checks the recipient's mute preferences — EXCEPT the two
 * mandatory types (document_for_review, handover_received), which are
 * always delivered (NT-02).
 */
class NotificationService
{
    /** Returns the created notification, or null when the user muted the (mutable) type. */
    public function notify(User $user, string $type, string $title, ?string $body = null, array $data = []): ?Notification
    {
        if (! Notification::isMandatory($type) && $this->isMuted($user, $type)) {
            return null;
        }

        return Notification::create([
            'user_id' => $user->id,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'data' => $data === [] ? null : $data,
        ]);
    }

    public function isMuted(User $user, string $type): bool
    {
        return UserNotificationPreference::where('user_id', $user->id)
            ->where('type', $type)
            ->where('muted', true)
            ->exists();
    }

    /**
     * The user's preference sheet: every known type with its muted flag
     * and whether it is mandatory (mandatory rows are display-only —
     * they can never be muted).
     *
     * @return array<int, array{type: string, muted: bool, mandatory: bool}>
     */
    public function preferencesFor(User $user): array
    {
        $rows = UserNotificationPreference::where('user_id', $user->id)
            ->pluck('muted', 'type');

        return array_map(fn (string $type) => [
            'type' => $type,
            'muted' => Notification::isMandatory($type) ? false : (bool) ($rows[$type] ?? false),
            'mandatory' => Notification::isMandatory($type),
        ], Notification::TYPES);
    }

    /**
     * Save mute flags. Returns the offending mandatory type when the
     * caller tried to mute one, null on success.
     *
     * @param  array<string, bool>  $flags  type => muted
     */
    public function savePreferences(User $user, array $flags): ?string
    {
        foreach ($flags as $type => $muted) {
            if ($muted && Notification::isMandatory($type)) {
                return $type;
            }
        }

        foreach ($flags as $type => $muted) {
            UserNotificationPreference::updateOrCreate(
                ['user_id' => $user->id, 'type' => $type],
                ['muted' => (bool) $muted],
            );
        }

        return null;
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
