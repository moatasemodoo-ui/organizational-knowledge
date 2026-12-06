<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One user's display preferences (Module 12): which calendar dates are
 * shown in (Gregorian by default, Hijri optional) and which numerals
 * (Western 0-9 by default, Eastern Arabic ٠-٩ optional). These affect
 * DISPLAY only — stored data is never converted.
 */
class UserPreference extends Model
{
    public const CALENDAR_GREGORIAN = 'gregorian';
    public const CALENDAR_HIJRI = 'hijri';

    public const NUMERALS_WESTERN = 'western';
    public const NUMERALS_EASTERN = 'eastern';

    public const LOCALE_AR = 'ar';
    public const LOCALE_EN = 'en';

    protected $fillable = ['user_id', 'date_calendar', 'numerals', 'locale', 'home_tour_completed'];

    protected function casts(): array
    {
        return [
            'home_tour_completed' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** The defaults for a user who never saved preferences. */
    public static function defaultsFor(User $user): self
    {
        return new self([
            'user_id' => $user->id,
            'date_calendar' => self::CALENDAR_GREGORIAN,
            'numerals' => self::NUMERALS_WESTERN,
            'locale' => self::LOCALE_AR,
            'home_tour_completed' => false,
        ]);
    }

    /** @return array{date_calendar: string, numerals: string, locale: string, home_tour_completed: bool} */
    public function toDisplayArray(): array
    {
        return [
            'date_calendar' => $this->date_calendar,
            'numerals' => $this->numerals,
            'locale' => $this->locale ?? self::LOCALE_AR,
            'home_tour_completed' => (bool) ($this->home_tour_completed ?? false),
        ];
    }
}
