import { flattenDepartments, useDepartments } from "@/hooks/use-content";
import { useDocuments } from "@/hooks/use-workflow";
import { useTranslations } from "@/i18n";
import type { DocumentStatus } from "@/services/workflow";
import { useState } from "react";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

const STATUS_STYLES: Record<DocumentStatus, string> = {
  draft: "bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100",
  in_review: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  approved: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  archived: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations("workflow");
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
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
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<DocumentStatus | undefined>(undefined);
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [mine, setMine] = useState(false);

  const departments = useDepartments();
  const documents = useDocuments({
    search: search || undefined,
    status,
    department_id: departmentId,
    mine: mine || undefined,
  });

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <h1 className="mb-5 text-2xl font-semibold text-gray-800 dark:text-white">{t("documents.title")}</h1>

      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("documents.searchPlaceholder")}
          className="min-w-52 flex-1 rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        />
        <select
          value={status ?? ""}
          onChange={(e) => setStatus(e.target.value ? (e.target.value as DocumentStatus) : undefined)}
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        >
          <option value="">{t("documents.allStatuses")}</option>
          {(["draft", "in_review", "approved", "archived"] as DocumentStatus[]).map((s) => (
            <option key={s} value={s}>{t(`documents.status.${s}`)}</option>
          ))}
        </select>
        <select
          value={departmentId ?? ""}
          onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        >
          <option value="">{t("documents.allDepartments")}</option>
          {flattenDepartments(departments.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:text-gray-200">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          {t("documents.mineOnly")}
        </label>
      </div>

      {documents.isLoading && <p className="text-gray-500">…</p>}
      {documents.data && documents.data.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-500 dark:border-gray-700">
          {t("documents.empty")}
        </p>
      )}
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
        {(documents.data ?? []).map((doc) => (
          <li key={doc.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <Link to={`/documents/${doc.id}`} className="font-medium text-gray-800 hover:text-brand-600 dark:text-white">
                {doc.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                <span>{t("documents.version")} {doc.version_number}</span>
                <span>· {doc.department_name}</span>
                <span>· {doc.author_name}</span>
                {doc.status === "in_review" && (
                  <span>· {t("detail.waitingDays", { days: doc.days_waiting })}</span>
                )}
              </div>
            </div>
            <LevelBadge level={doc.confidentiality_level} />
            <StatusBadge status={doc.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}
