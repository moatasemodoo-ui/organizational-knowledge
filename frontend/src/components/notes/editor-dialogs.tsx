import { useTranslations } from "@/i18n";
import { fetchNotes, type NoteSummary } from "@/services/content";
import { useEffect, useState } from "react";
import { btnCls, inputCls } from "./shared";

/**
 * The editor's insert dialogs (Module 2): link to another note, web
 * link, table and image — everything is inserted through a dialog,
 * never through typed syntax.
 */

function DialogShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-theme-xl dark:border-gray-800 dark:bg-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-4 text-base font-semibold text-gray-800 dark:text-white">{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function NoteLinkDialog({ onClose, onPick }: { onClose: () => void; onPick: (note: NoteSummary) => void }) {
  const t = useTranslations("content");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NoteSummary[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchNotes({ search: query || undefined }).then(setResults).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <DialogShell title={t("editor.linkDialog.title")} onClose={onClose}>
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("editor.linkDialog.search")}
        className={inputCls}
      />
      <ul className="mt-3 max-h-64 overflow-auto">
        {results.length === 0 && <li className="p-2 text-sm text-gray-500">{t("editor.linkDialog.empty")}</li>}
        {results.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => onPick(note)}
              className="w-full rounded-lg p-2 text-start hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <span className="block font-medium text-gray-800 dark:text-white">{note.title}</span>
              <span className="text-xs text-gray-500">{note.department_name}</span>
            </button>
          </li>
        ))}
      </ul>
    </DialogShell>
  );
}

export function WebLinkDialog({ onClose, onApply }: { onClose: () => void; onApply: (url: string | null) => void }) {
  const t = useTranslations("content");
  const [url, setUrl] = useState("https://");
  return (
    <DialogShell title={t("editor.webLinkDialog.title")} onClose={onClose}>
      <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} dir="ltr" />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onApply(url)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
        >
          {t("editor.webLinkDialog.apply")}
        </button>
        <button type="button" onClick={() => onApply(null)} className={btnCls}>
          {t("editor.webLinkDialog.remove")}
        </button>
      </div>
    </DialogShell>
  );
}

export function TableDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (rows: number, cols: number) => void }) {
  const t = useTranslations("content");
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  return (
    <DialogShell title={t("editor.tableDialog.title")} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{t("editor.tableDialog.rows")}</span>
          <input type="number" min={1} max={20} value={rows} onChange={(e) => setRows(Number(e.target.value))} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{t("editor.tableDialog.cols")}</span>
          <input type="number" min={1} max={10} value={cols} onChange={(e) => setCols(Number(e.target.value))} className={inputCls} />
        </label>
      </div>
      <button
        type="button"
        onClick={() => onInsert(rows, cols)}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
      >
        {t("editor.tableDialog.insert")}
      </button>
    </DialogShell>
  );
}

export function ImageDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (url: string) => void }) {
  const t = useTranslations("content");
  const [url, setUrl] = useState("");
  return (
    <DialogShell title={t("editor.imageDialog.title")} onClose={onClose}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{t("editor.imageDialog.url")}</span>
        <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} dir="ltr" />
      </label>
      <button
        type="button"
        disabled={!url}
        onClick={() => onInsert(url)}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-50"
      >
        {t("editor.imageDialog.insert")}
      </button>
    </DialogShell>
  );
}
