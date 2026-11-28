<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\UserPreference;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * "My preferences" (Modules 9 + 12): my notification mute flags and my
 * display preferences (calendar, numerals). Always about the CALLER —
 * there is no user id in these routes, so nobody can touch anyone
 * else's preferences.
 */
class MePreferencesController extends Controller
{
    public function __construct(private NotificationService $notifications)
    {
    }

    public function notificationPreferences(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $this->notifications->preferencesFor($request->user()),
        ]);
    }

    public function updateNotificationPreferences(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'preferences' => ['required', 'array'],
            'preferences.*' => ['boolean'],
        ]);

        $flags = [];
        foreach ($validated['preferences'] as $type => $muted) {
            if (! in_array($type, Notification::TYPES, true)) {
                return response()->json([
                    'code' => 'validation',
                    'message' => 'نوع إشعار غير معروف: '.$type,
                ], 422);
            }
            $flags[$type] = (bool) $muted;
        }

        $offending = $this->notifications->savePreferences($user, $flags);
        if ($offending !== null) {
            return response()->json([
                'code' => 'mandatory_notification',
                'message' => 'هذا النوع من الإشعارات إلزامي ولا يمكن كتمه: '.$offending,
            ], 422);
        }

        return response()->json([
            'data' => $this->notifications->preferencesFor($user),
        ]);
    }

    public function preferences(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $this->displayPreferences($request->user()),
        ]);
    }

    public function updatePreferences(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'date_calendar' => ['sometimes', Rule::in([UserPreference::CALENDAR_GREGORIAN, UserPreference::CALENDAR_HIJRI])],
            'numerals' => ['sometimes', Rule::in([UserPreference::NUMERALS_WESTERN, UserPreference::NUMERALS_EASTERN])],
            'locale' => ['sometimes', Rule::in([UserPreference::LOCALE_AR, UserPreference::LOCALE_EN])],
            'home_tour_completed' => ['sometimes', 'boolean'],
        ]);

        $prefs = UserPreference::firstOrCreate(
            ['user_id' => $user->id],
            [
                'date_calendar' => UserPreference::CALENDAR_GREGORIAN,
                'numerals' => UserPreference::NUMERALS_WESTERN,
                'locale' => UserPreference::LOCALE_AR,
                'home_tour_completed' => false,
            ],
        );
        $prefs->update($validated);

        return response()->json(['data' => $prefs->fresh()->toDisplayArray()]);
    }

    /** @return array{date_calendar: string, numerals: string} */
    public static function displayPreferences($user): array
    {
        $prefs = $user->relationLoaded('preferences')
            ? $user->preferences
            : UserPreference::where('user_id', $user->id)->first();

        return ($prefs ?? UserPreference::defaultsFor($user))->toDisplayArray();
    }
}
