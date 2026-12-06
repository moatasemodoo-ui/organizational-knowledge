import { useTranslations } from "@/i18n";
import type { Suggestion } from "@/lib/format-assistant";

/**
 * The format assistant panel (Module 2).
 * Rule-based suggestions with a one-click apply; it never blocks saving
 * and never shows red errors — the parent owns applying a suggestion.
 */
export function FormatAssistantPanel({
  suggestions,
  onApply,
}: {
  suggestions: Suggestion[];
  onApply: (suggestion: Suggestion) => void;
}) {
  const t = useTranslations("content");

  return (
    <aside className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="px-5 py-4">
        <h3 className="text-base font-medium text-gray-800 dark:text-white/90">{t("editor.assistant.title")}</h3>
      </div>
      <div className="border-t border-gray-100 p-4 dark:border-gray-800 sm:p-5">
      {suggestions.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("editor.assistant.empty")}</p>
      )}
      <ul className="grid gap-2">
        {suggestions.map((suggestion, i) => (
          <li
            key={`${suggestion.rule}-${suggestion.path.join(".")}-${i}`}
            className="flex items-center justify-between gap-2 rounded-xl bg-warning-50 p-3 text-sm text-warning-700 dark:bg-warning-950/30 dark:text-warning-400"
          >
            <span>{t(`editor.assistant.rules.${suggestion.rule}`) || suggestion.message}</span>
            <button
              type="button"
              className="shrink-0 rounded-lg bg-warning-500 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-warning-600"
              onClick={() => onApply(suggestion)}
            >
              {t("editor.assistant.apply")}
            </button>
          </li>
        ))}
      </ul>
      </div>
    </aside>
  );
}
