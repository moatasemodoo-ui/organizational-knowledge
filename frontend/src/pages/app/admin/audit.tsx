import { useAuditLogs } from "@/hooks/use-platform";
import { useLocale, useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { localizeSystemName } from "@/lib/localize-system-text";
import type { AuditFilters } from "@/services/platform";
import { auditExportUrl, downloadExport } from "@/services/platform";
import { useState } from "react";
import { useSearchParams } from "react-router";
import {
  ComponentCard,
  emptyStateClass,
  filterInputClass,
  primaryBtnClass,
  secondaryBtnClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
  thClass,
  theadClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";

/**
 * Module 7 — the audit viewer (Admin / Knowledge Manager). Filters +
 * table + CSV export with the same filters. The log holds
 * change-events only; reads are never in it.
 */
export default function AuditPage() {
  const t = useTranslations("platform");
  const locale = useLocale();
  const { formatDate } = useFormat();
  const [searchParams] = useSearchParams();
  const initialFilters: AuditFilters = {
    actor_id: searchParams.get("actor_id") ? Number(searchParams.get("actor_id")) : undefined,
    item_type: searchParams.get("item_type") ?? undefined,
    action: searchParams.get("action") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    page: 1,
  };
  const [draft, setDraft] = useState<AuditFilters>(initialFilters);
  const [filters, setFilters] = useState<AuditFilters>(initialFilters);
  const logs = useAuditLogs(filters);

  const set = (key: keyof AuditFilters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setDraft((d) => ({ ...d, [key]: value === "" ? undefined : value }));
  };

  const selectClass = filterInputClass;
  const plainInputClass = `${filterInputClass} px-3`;

  return (
    <div>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <PageBreadcrumb pageTitle={t("audit.title")} />
        </div>
        <button
          type="button"
          className={secondaryBtnClass}
          onClick={() => void downloadExport(auditExportUrl(filters), "audit-logs.csv")}
        >
          {t("audit.exportCsv")}
        </button>
      </div>
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{t("audit.subtitle")}</p>

      <div className="mb-6">
        <ComponentCard>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setFilters({ ...draft, page: 1 });
            }}
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("audit.filters.action")}</span>
              <input className={plainInputClass} value={draft.action ?? ""} onChange={set("action")} placeholder="note.created" dir="ltr" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("audit.filters.itemType")}</span>
              <select className={selectClass} value={draft.item_type ?? ""} onChange={set("item_type")}>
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
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("audit.filters.actorId")}</span>
              <input
                className={plainInputClass}
                type="number"
                value={draft.actor_id ?? ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, actor_id: e.target.value === "" ? undefined : Number(e.target.value) }))
                }
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("audit.filters.from")}</span>
              <input className={plainInputClass} type="date" value={draft.from ?? ""} onChange={set("from")} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("audit.filters.to")}</span>
              <input className={plainInputClass} type="date" value={draft.to ?? ""} onChange={set("to")} />
            </label>
            <button type="submit" className={primaryBtnClass}>
              {t("audit.filters.apply")}
            </button>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => {
                setDraft({});
                setFilters({ page: 1 });
              }}
            >
              {t("audit.filters.clear")}
            </button>
          </form>
        </ComponentCard>
      </div>

      {logs.data && logs.data.items.length === 0 && <div className={emptyStateClass}>{t("audit.empty")}</div>}

      {logs.data && logs.data.items.length > 0 && (
        <>
          <div className={tableWrapClass}>
            <div className={tableScrollClass}>
              <table className="w-full">
                <thead className={theadClass}>
                  <tr>
                    <th className={thClass}>{t("audit.columns.time")}</th>
                    <th className={thClass}>{t("audit.columns.actor")}</th>
                    <th className={thClass}>{t("audit.columns.action")}</th>
                    <th className={thClass}>{t("audit.columns.item")}</th>
                    <th className={thClass}>{t("audit.columns.ip")}</th>
                  </tr>
                </thead>
                <tbody className={tbodyClass}>
                  {logs.data.items.map((row) => {
                    const actorLabel = localizeSystemName(row.actor_name, locale) || "—";
                    const itemLabel = row.item_type
                      ? `${t(`audit.itemTypes.${row.item_type}`, {}) || row.item_type}${row.item_title ? ` — ${row.item_title}` : ""}${row.item_id ? ` #${row.item_id}` : ""}`
                      : "—";
                    return (
                    <tr key={row.id} className="h-14 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                      <td className={`${tdClass} whitespace-nowrap`}>{formatDate(row.created_at)}</td>
                      <td className={`${tdClass} max-w-[180px] truncate`} title={actorLabel}>{actorLabel}</td>
                      <td className={`${tdClass} max-w-[200px] truncate font-mono text-xs`} dir="ltr" title={row.action}>
                        {row.action}
                      </td>
                      <td className={`${tdClass} max-w-[260px] truncate`} title={itemLabel}>
                        {itemLabel}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap font-mono text-xs`} dir="ltr">
                        {row.ip_address ?? ""}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={filters.page === 1}
              className={secondaryBtnClass}
              onClick={() => setFilters((f) => ({ ...f, page: Math.max(1, (f.page ?? 1) - 1) }))}
            >
              ‹
            </button>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              {t("audit.page", { page: logs.data.meta.current_page, pages: logs.data.meta.last_page })}
            </span>
            <button
              type="button"
              disabled={logs.data.meta.current_page >= logs.data.meta.last_page}
              className={secondaryBtnClass}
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
