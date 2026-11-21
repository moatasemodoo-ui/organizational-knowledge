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
    <aside className="rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
      <h3 className="mb-2 text-sm font-medium text-gray-800 dark:text-white">{t("editor.assistant.title")}</h3>
      {suggestions.length === 0 && (
        <p className="text-sm text-gray-500">{t("editor.assistant.empty")}</p>
      )}
      <ul className="grid gap-2">
        {suggestions.map((suggestion, i) => (
          <li
            key={`${suggestion.rule}-${suggestion.path.join(".")}-${i}`}
            className="flex items-center justify-between gap-2 rounded-lg bg-yellow-50 p-2 text-sm text-yellow-900 dark:bg-yellow-900/20 dark:text-yellow-100"
          >
            <span>{suggestion.message}</span>
            <button
              type="button"
              className="shrink-0 rounded-md bg-yellow-500/90 px-2 py-1 text-xs font-medium text-white hover:bg-yellow-600"
              onClick={() => onApply(suggestion)}
            >
              {t("editor.assistant.apply")}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
