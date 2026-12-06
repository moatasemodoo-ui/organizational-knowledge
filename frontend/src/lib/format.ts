import { usePreferences } from "@/contexts/preferences-context";
import { useLocale } from "@/i18n";
import type { Locale } from "@/i18n/routing";

/**
 * Display formatting (Module 12). Two per-user preferences change how
 * dates and numbers LOOK — never the stored data:
 * - date_calendar: gregorian (default) | hijri → Intl calendar.
 * - numerals: western 0-9 (default) | eastern ٠-٩ → digit mapping.
 */

export interface DisplayPreferences {
  date_calendar: "gregorian" | "hijri";
  numerals: "western" | "eastern";
  locale?: "ar" | "en";
  home_tour_completed?: boolean;
}

export const DEFAULT_PREFERENCES: DisplayPreferences = {
  date_calendar: "gregorian",
  numerals: "western",
  locale: "ar",
  home_tour_completed: false,
};

const EASTERN_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

export function toEasternDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => EASTERN_DIGITS[Number(d)]);
}

export function formatNumber(value: number, prefs: DisplayPreferences): string {
  const text = String(value);
  return prefs.numerals === "eastern" ? toEasternDigits(text) : text;
}

export function formatDate(
  value: string | Date,
  prefs: DisplayPreferences,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const calendar = prefs.date_calendar === "hijri" ? "islamic" : "gregory";
  const text = new Intl.DateTimeFormat(locale === "ar" ? "ar-SA" : "en-GB", {
    calendar,
    dateStyle: "medium",
    ...options,
  }).format(date);
  // Intl with ar-SA already emits Eastern digits for the islamic
  // calendar; for consistency apply the user's numeral choice last.
  return prefs.numerals === "eastern" ? toEasternDigits(text) : text;
}

/** Hook binding the pure formatters to the current user's preferences + UI locale. */
export function useFormat() {
  const { preferences } = usePreferences();
  const locale = useLocale();
  return {
    formatDate: (value: string | Date, options?: Intl.DateTimeFormatOptions) =>
      formatDate(value, preferences, locale, options),
    formatNumber: (value: number) => formatNumber(value, preferences),
  };
}
