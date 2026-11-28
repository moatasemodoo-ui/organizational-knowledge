import { modalBackdropClass, modalPanelClass, primaryBtnClass } from "@/components/shared/component-card";
import { useTranslations } from "@/i18n";

const HELP_INDICES = [0, 1, 2, 3, 4, 5] as const;

/**
 * KV-02.11 / UI Principle 7: 6-item in-editor quick help guide in plain language.
 * Shared cleanly between the Note Editor toolbar and the Home first-use tour Step 3.
 */
export function EditorHelpDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("content");

  return (
    <div className={modalBackdropClass} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-help-title"
        className={`${modalPanelClass} max-w-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 id="editor-help-title" className="text-base font-semibold text-gray-800 dark:text-white">
              {t("editor.helpDialog.title")}
            </h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("editor.helpDialog.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("editor.helpDialog.close")}
            className="inline-flex size-9 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          >
            ✕
          </button>
        </div>

        <ol className="grid max-h-[60vh] gap-3 overflow-y-auto sm:grid-cols-2">
          {HELP_INDICES.map((index) => (
            <li
              key={index}
              className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/[0.02]"
            >
              <h4 className="text-sm font-semibold text-gray-800 dark:text-white">
                {t(`editor.helpDialog.items.${index}.title`)}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                {t(`editor.helpDialog.items.${index}.body`)}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex justify-end">
          <button type="button" className={primaryBtnClass} onClick={onClose}>
            {t("editor.helpDialog.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
