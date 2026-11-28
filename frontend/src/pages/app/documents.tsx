import { flattenDepartments, useDepartments } from "@/hooks/use-content";
import { useDocuments } from "@/hooks/use-workflow";
import { useLocale, useTranslations } from "@/i18n";
import { localizeSystemName } from "@/lib/localize-system-text";
import type { DocumentStatus } from "@/services/workflow";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  checkboxClass,
  emptyStateClass,
  filterInputClass,
  pillClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { LevelBadge } from "./notes";

const STATUS_STYLES: Record<DocumentStatus, string> = {
  draft: "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-white/80",
  in_review: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400",
  approved: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
  archived: "bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-500",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations("workflow");
  return (
    <span className={`${pillClass} ${STATUS_STYLES[status]}`}>
      {t(`documents.status.${status}`)}
    </span>
  );
}

/**
 * Module 6 — Official documents: everything I may read, with the
 * lifecycle state colour-coded (grey draft, orange in review, green
 * approved, blue archived).
 */
export default function DocumentsPage() {
  const t = useTranslations("workflow");
  const locale = useLocale();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [status, setStatus] = useState<DocumentStatus | undefined>(() => {
    const v = searchParams.get("status");
    return v === "draft" || v === "in_review" || v === "approved" || v === "archived" ? v : undefined;
  });
  const [departmentId, setDepartmentId] = useState<number | undefined>(() => {
    const v = searchParams.get("department_id");
    return v ? Number(v) : undefined;
  });
  const projectId = searchParams.get("project_id") ? Number(searchParams.get("project_id")) : undefined;
  const [mine, setMine] = useState(() => searchParams.get("mine") === "1");

  const departments = useDepartments();
  const documents = useDocuments({
    search: search || undefined,
    status,
    department_id: departmentId,
    project_id: projectId,
    mine: mine || undefined,
  });

  return (
    <div>
      <PageBreadcrumb pageTitle={t("documents.title")} />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("documents.searchPlaceholder")}
          className={`${filterInputClass} min-w-52 flex-1`}
        />
        <select
          value={status ?? ""}
          onChange={(e) => setStatus(e.target.value ? (e.target.value as DocumentStatus) : undefined)}
          className={filterInputClass}
        >
          <option value="">{t("documents.allStatuses")}</option>
          {(["draft", "in_review", "approved", "archived"] as DocumentStatus[]).map((s) => (
            <option key={s} value={s}>{t(`documents.status.${s}`)}</option>
          ))}
        </select>
        <select
          value={departmentId ?? ""}
          onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}
          className={filterInputClass}
        >
          <option value="">{t("documents.allDepartments")}</option>
          {flattenDepartments(departments.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>
        <label
          className={`flex h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm font-medium shadow-theme-xs transition ${
            mine
              ? "border-brand-300 bg-brand-50 text-brand-600 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-300"
              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
          }`}
        >
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className={checkboxClass} />
          {t("documents.mineOnly")}
        </label>
      </div>

      {documents.isLoading && <p className="py-12 text-center text-xs text-gray-400">…</p>}
      {documents.data && documents.data.length === 0 && (
        <p className={emptyStateClass}>{t("documents.empty")}</p>
      )}
      {documents.data && documents.data.length > 0 && (
        <div className={tableWrapClass}>
          <div className={tableScrollClass}>
            <table className="w-full">
              <tbody className={tbodyClass}>
                {documents.data.map((doc) => (
                  <tr key={doc.id} className="h-14 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                    <td className={`${tdClass} max-w-[360px]`}>
                      <Link
                        to={`/documents/${doc.id}`}
                        title={doc.title}
                        className="block truncate text-sm font-semibold text-gray-800 transition hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                      >
                        {doc.title}
                      </Link>
                      <div className="mt-1 flex items-center gap-2 truncate text-xs text-gray-500 dark:text-gray-400">
                        <span>{t("documents.version")} {doc.version_number}</span>
                        <span>· {doc.department_name}</span>
                        <span>· {localizeSystemName(doc.author_name, locale)}</span>
                        {doc.status === "in_review" && (
                          <span>· {t("detail.waitingDays", { days: doc.days_waiting })}</span>
                        )}
                      </div>
                    </td>
                    <td className={tdClass}>
                      <LevelBadge level={doc.confidentiality_level} />
                    </td>
                    <td className={tdClass}>
                      <StatusBadge status={doc.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
