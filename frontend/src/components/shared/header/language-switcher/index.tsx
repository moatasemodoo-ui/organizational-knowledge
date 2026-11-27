import { useChangeLocale, useLocale } from "@/i18n";
import type { Locale } from "@/i18n/routing";

/**
 * Header language toggle (EN / عربي), matching the Term-1 prototype's
 * LanguageSwitcher pill. Uses the existing i18n locale hook so language
 * persistence and full RTL/LTR direction switching stay unchanged.
 */
export default function LanguageSwitcher() {
  const locale = useLocale() as Locale;
  const changeLocale = useChangeLocale();

  return (
    <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1 text-xs dark:border-gray-800 dark:bg-gray-900">
      <button
        type="button"
        onClick={() => changeLocale("en")}
        aria-pressed={locale === "en"}
        className={`rounded-md px-2.5 py-1 font-medium transition ${
          locale === "en"
            ? "bg-white text-brand-600 shadow-xs dark:bg-gray-800 dark:text-white"
            : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
        }`}
        title="English"
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => changeLocale("ar")}
        aria-pressed={locale === "ar"}
        className={`rounded-md px-2.5 py-1 font-medium transition ${
          locale === "ar"
            ? "bg-white text-brand-600 shadow-xs dark:bg-gray-800 dark:text-white"
            : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
        }`}
        title="العربية (RTL)"
      >
        عربي
      </button>
    </div>
  );
}
