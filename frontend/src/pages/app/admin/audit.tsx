import { useAuditLogs } from "@/hooks/use-platform";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import type { AuditFilters } from "@/services/platform";
import { auditExportUrl, downloadExport } from "@/services/platform";
import { useState } from "react";

/**
 * Module 7 — the audit viewer (Admin / Knowledge Manager). Filters +
 * table + CSV export with the same filters. The log holds
 * change-events only; reads are never in it.
 */
export default function AuditPage() {
  const t = useTranslations("platform");
  const { formatDate } = useFormat();
  const [draft, setDraft] = useState<AuditFilters>({});
  const [filters, setFilters] = useState<AuditFilters>({ page: 1 });
  const logs = useAuditLogs(filters);

  const set = (key: keyof AuditFilters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setDraft((d) => ({ ...d, [key]: value === "" ? undefined : value }));
  };

  const inputClass =
    "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("audit.title")}</h1>
        <span className="flex-1" />
        <button
          type="button"
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          onClick={() => void downloadExport(auditExportUrl(filters), "audit-logs.csv")}
        >
          {t("audit.exportCsv")}
        </button>
      </div>
      <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">{t("audit.subtitle")}</p>

      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...draft, page: 1 });
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">{t("audit.filters.action")}</span>
          <input className={inputClass} value={draft.action ?? ""} onChange={set("action")} placeholder="note.created" dir="ltr" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">{t("audit.filters.itemType")}</span>
          <select className={inputClass} value={draft.item_type ?? ""} onChange={set("item_type")}>
            <option value=""></option>
            {["note", "file", "document", "user", "department", "project", "password_reset_request", "setting", "backup"].map(
              (type) => (
                <option key={type} value={type}>
                  {t(`audit.itemTypes.${type}`)}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">{t("audit.filters.actorId")}</span>
          <input
            className={inputClass}
            type="number"
            value={draft.actor_id ?? ""}
            onChange={(e) =>
              setDraft((d) => ({ ...d, actor_id: e.target.value === "" ? undefined : Number(e.target.value) }))
            }
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">{t("audit.filters.from")}</span>
          <input className={inputClass} type="date" value={draft.from ?? ""} onChange={set("from")} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-gray-500">{t("audit.filters.to")}</span>
          <input className={inputClass} type="date" value={draft.to ?? ""} onChange={set("to")} />
        </label>
        <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
          {t("audit.filters.apply")}
        </button>
        <button
          type="button"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200"
          onClick={() => {
            setDraft({});
            setFilters({ page: 1 });
          }}
        >
          {t("audit.filters.clear")}
        </button>
      </form>

      {logs.data && logs.data.items.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500 dark:border-gray-700">
          {t("audit.empty")}
        </p>
      )}

      {logs.data && logs.data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 dark:text-gray-400">
                  <th className="p-3 text-start font-medium">{t("audit.columns.time")}</th>
                  <th className="p-3 text-start font-medium">{t("audit.columns.actor")}</th>
                  <th className="p-3 text-start font-medium">{t("audit.columns.action")}</th>
                  <th className="p-3 text-start font-medium">{t("audit.columns.item")}</th>
                  <th className="p-3 text-start font-medium">{t("audit.columns.ip")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.data.items.map((row) => (
                  <tr key={row.id} className="border-t border-gray-100 dark:border-gray-800">
                    <td className="p-3 whitespace-nowrap">{formatDate(row.created_at)}</td>
                    <td className="p-3">{row.actor_name ?? "—"}</td>
                    <td className="p-3 font-mono text-xs" dir="ltr">
                      {row.action}
                    </td>
                    <td className="p-3">
                      {row.item_type
                        ? `${t(`audit.itemTypes.${row.item_type}`, {}) || row.item_type}${row.item_title ? ` — ${row.item_title}` : ""}${row.item_id ? ` #${row.item_id}` : ""}`
                        : "—"}
                    </td>
                    <td className="p-3 font-mono text-xs" dir="ltr">
                      {row.ip_address ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
            <button
              type="button"
              disabled={filters.page === 1}
              className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40 dark:border-gray-700"
              onClick={() => setFilters((f) => ({ ...f, page: Math.max(1, (f.page ?? 1) - 1) }))}
            >
              ‹
            </button>
            <span>{t("audit.page", { page: logs.data.meta.current_page, pages: logs.data.meta.last_page })}</span>
            <button
              type="button"
              disabled={logs.data.meta.current_page >= logs.data.meta.last_page}
              className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40 dark:border-gray-700"
              onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) + 1 }))}
            >
              ›
            </button>
          </div>
        </>
      )}
    </div>
  );
}
