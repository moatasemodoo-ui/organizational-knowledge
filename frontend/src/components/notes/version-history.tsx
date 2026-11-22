import { useTranslations } from "@/i18n";
import type { NoteVersion } from "@/services/content";
import { btnCls } from "./shared";

export type ComparePair = { a: number; b: number };

/**
 * The version history panel (Module 2): the saved-version timeline with
 * restore and two-version compare. Presentational — the parent owns the
 * queries and mutations and passes their results in.
 */
export function VersionHistoryPanel({
  versions,
  canEdit,
  onRestore,
  comparePair,
  onPickCompare,
  onRunCompare,
  compareData,
}: {
  versions: NoteVersion[];
  canEdit: boolean;
  onRestore: (versionId: number) => void;
  comparePair: ComparePair | null;
  onPickCompare: (versionId: number) => void;
  onRunCompare: (pair: ComparePair) => void;
  compareData?: { from: NoteVersion; to: NoteVersion };
}) {
  const t = useTranslations("content");

  return (
    <div className="mt-6 rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="px-6 py-5">
        <h3 className="text-base font-medium text-gray-800 dark:text-white/90">{t("editor.history.title")}</h3>
      </div>
      <div className="border-t border-gray-100 p-4 dark:border-gray-800 sm:p-6">
      {versions.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("editor.history.empty")}</p>
      )}
      <ul className="grid gap-2">
        {versions.map((version) => (
          <li
            key={version.id}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 p-3.5 transition hover:border-brand-200 dark:border-gray-800 dark:hover:border-brand-800"
          >
            <span className="font-medium text-gray-800 dark:text-white">
              {t("editor.history.title")} {version.version_number}
            </span>
            <span className="text-xs text-gray-500">
              {version.created_by_name} · {new Date(version.created_at).toLocaleString()}
            </span>
            {version.change_note && <span className="text-sm text-gray-600 dark:text-gray-300">{version.change_note}</span>}
            <span className="flex-1" />
            {canEdit && (
              <button
                type="button"
                className={btnCls}
                onClick={() => onRestore(version.id)}
              >
                {t("editor.history.restore")}
              </button>
            )}
            <button
              type="button"
              className={btnCls}
              onClick={() => onPickCompare(version.id)}
            >
              {t("editor.history.compare")}
            </button>
          </li>
        ))}
      </ul>
      {comparePair && comparePair.a !== comparePair.b && (
        <button
          type="button"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
          onClick={() => onRunCompare(comparePair)}
        >
          {t("editor.history.compareWith")}: {comparePair.a} ← {comparePair.b}
        </button>
      )}
      {compareData && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {[compareData.from, compareData.to].map((v) => (
            <div key={v.id} className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
              <p className="mb-2 text-xs font-medium text-gray-500">
                {t("editor.history.title")} {v.version_number} · {new Date(v.created_at).toLocaleString()}
              </p>
              <pre className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-200">{v.plain_text}</pre>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
