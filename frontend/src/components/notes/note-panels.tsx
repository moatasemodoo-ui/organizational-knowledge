import {
  ComponentCard,
  dangerOutlineBtnClass,
  formInputClass,
  formLabelClass,
  modalBackdropClass,
  modalPanelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { useRenameNote, useRetireNoteAlias } from "@/hooks/use-content";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { contentError, type AliasItem, type BacklinkItem, type NoteDetail } from "@/services/content";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";

/** Formal Rename Dialog (KV-05.7–12) replacing inline blur-save. */
export function RenameNoteDialog({
  note,
  onClose,
}: {
  note: NoteDetail;
  onClose: () => void;
}) {
  const t = useTranslations("content");
  const renameMutation = useRenameNote(note.id);
  const [title, setTitle] = useState(note.title);
  const [error, setError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);

  const submitTitle = (candidate: string) => {
    setError(null);
    setSuggested(null);
    const trimmed = candidate.trim();
    if (!trimmed || trimmed.length > 255) {
      setError(t("editor.rename.requiredError"));
      return;
    }
    if (trimmed === note.title) {
      setError(t("editor.rename.unchangedError"));
      return;
    }

    renameMutation.mutate(trimmed, {
      onSuccess: () => onClose(),
      onError: (err) => {
        const parsed = contentError(err);
        setError(parsed.message);
        setSuggested(parsed.suggested_title ?? null);
      },
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitTitle(title);
  };

  return (
    <div className={modalBackdropClass} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-note-title"
        className={modalPanelClass}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="rename-note-title" className="text-base font-semibold text-gray-800 dark:text-white">
          {t("editor.rename.dialogTitle")}
        </h3>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {t("editor.rename.hint")}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
          >
            <p>{error}</p>
            {suggested && (
              <button
                type="button"
                className="mt-1 text-xs font-semibold underline"
                onClick={() => {
                  setTitle(suggested);
                  submitTitle(suggested);
                }}
              >
                {t("notes.useSuggested")}: {suggested}
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <label className="block">
            <span className={formLabelClass}>{t("editor.rename.label")}</span>
            <input
              autoFocus
              type="text"
              maxLength={255}
              className={formInputClass}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryBtnClass} onClick={onClose}>
              {t("editor.rename.cancel")}
            </button>
            <button type="submit" className={primaryBtnClass} disabled={renameMutation.isPending}>
              {t("editor.rename.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Manage Aliases panel (KV-05.9–13): lists prior titles & lets authorized editors retire them. */
export function AliasesPanel({
  note,
  canEdit,
}: {
  note: NoteDetail;
  canEdit: boolean;
}) {
  const t = useTranslations("content");
  const retireMutation = useRetireNoteAlias(note.id);
  const [error, setError] = useState<string | null>(null);

  const items: AliasItem[] =
    note.alias_items ??
    (note.aliases ?? []).map((title, idx) => ({ id: -(idx + 1), title, created_at: null }));

  return (
    <ComponentCard title={t("editor.aliasesPanel.title")}>
      <p className="text-xs text-gray-500 dark:text-gray-400">{t("editor.aliasesPanel.notice")}</p>
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-error-600 dark:text-error-400">
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-gray-400 dark:text-gray-500">{t("editor.aliasesPanel.empty")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-800">
          {items.map((alias) => (
            <li key={`${alias.id}-${alias.title}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{alias.title}</span>
              {canEdit && alias.id > 0 && (
                <button
                  type="button"
                  disabled={retireMutation.isPending}
                  className={dangerOutlineBtnClass}
                  onClick={() => {
                    setError(null);
                    retireMutation.mutate(alias.id, {
                      onError: (err) => setError(contentError(err).message),
                    });
                  }}
                >
                  {t("editor.aliasesPanel.retire")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </ComponentCard>
  );
}

/**
 * Authorized Backlinks panel (KV-04.6, KV-04.8):
 * Displays only authorized linking notes + count, or "No backlinks found".
 */
export function BacklinksPanel({ note }: { note: NoteDetail }) {
  const t = useTranslations("content");
  const { formatDate, formatNumber } = useFormat();
  const backlinks: BacklinkItem[] = note.backlinks ?? [];
  const count = note.backlinks_count ?? backlinks.length;

  return (
    <ComponentCard title={t("editor.backlinks.title", { count: formatNumber(count) })}>
      {backlinks.length === 0 ? (
        <p className="py-2 text-sm text-gray-500 dark:text-gray-400">{t("editor.backlinks.empty")}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {backlinks.map((item) => (
            <Link
              key={item.id}
              to={`/notes/${item.id}`}
              className="block rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 transition hover:border-brand-400 hover:bg-white dark:border-gray-800 dark:bg-white/[0.02] dark:hover:border-brand-500"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-800 dark:text-white">{item.title}</span>
                {item.department_name && (
                  <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-theme-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                    {item.department_name}
                  </span>
                )}
              </div>
              {item.preview && (
                <p className="mt-1.5 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">{item.preview}</p>
              )}
              {item.updated_at && (
                <p className="mt-1.5 text-[11px] text-gray-400">{formatDate(item.updated_at)}</p>
              )}
            </Link>
          ))}
        </div>
      )}
    </ComponentCard>
  );
}
