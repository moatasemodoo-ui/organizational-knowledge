import { ComponentCard, secondaryBtnClass } from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { useOverview } from "@/hooks/use-platform";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { downloadExport } from "@/services/platform";
import { LevelBadge } from "./notes";

/**
 * Module 10 — the manager Overview: ONE page, SIX cards. Aggregates
 * only, scoped to the manager's departments by the server; a title the
 * manager may not view arrives as null and renders as "غير متاح".
 * Each card expands in place to its list (no separate detail pages).
 *
 * Stage-2 re-skin: the six cards are the prototype Reports page's
 * ComponentCards with its table/list language. Data unchanged.
 */
export default function OverviewPage() {
  const t = useTranslations("platform");
  const overview = useOverview();
  const { formatDate, formatNumber } = useFormat();
  const data = overview.data;

  const empty = <p className="py-4 text-center text-xs text-gray-400">{t("overview.empty")}</p>;

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <PageBreadcrumb pageTitle={t("overview.title")} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.subtitle")}</p>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=pdf", "overview.pdf")}
          className={secondaryBtnClass}
        >
          {t("overview.exportPdf")}
        </button>
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=xlsx", "overview.xlsx")}
          className={secondaryBtnClass}
        >
          {t("overview.exportExcel")}
        </button>
      </div>

      {overview.isLoading && <p className="text-gray-500">…</p>}

      {data && (
        <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
          {/* Card 1 — content by department */}
          <ComponentCard title={t("overview.cards.contentByDepartment")}>
            {data.content_by_department.length === 0 ? (
              empty
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 dark:border-gray-800">
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400"></th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        {t("overview.notes")}
                      </th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        {t("overview.files")}
                      </th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        {t("overview.documents")}
                      </th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        {t("overview.total")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {data.content_by_department.map((row) => (
                      <tr key={row.department_id}>
                        <td className="px-4 py-3.5 font-medium text-gray-800 dark:text-white">
                          {row.department_name}
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">
                          {formatNumber(row.notes)}
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">
                          {formatNumber(row.files)}
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">
                          {formatNumber(row.documents)}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-gray-800 dark:text-white">
                          {formatNumber(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ComponentCard>

          {/* Card 2 — documents in review */}
          <ComponentCard
            title={`${t("overview.cards.documentsInReview")} (${formatNumber(data.documents_in_review.count)})`}
          >
            {data.documents_in_review.items.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.documents_in_review.items.map((doc) => (
                  <div key={doc.id} className="flex flex-wrap items-center gap-2 py-3.5 text-sm">
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">
                      {doc.title ?? t("overview.hiddenTitle")}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {doc.department_name} · {t("overview.author")}: {doc.author_name} ·{" "}
                      {t("overview.daysWaiting", { days: formatNumber(doc.days_waiting) })}
                    </span>
                    <LevelBadge level={doc.confidentiality_level} />
                  </div>
                ))}
              </div>
            )}
          </ComponentCard>

          {/* Card 3 — ongoing handovers */}
          <ComponentCard
            title={`${t("overview.cards.ongoingHandovers")} (${formatNumber(data.ongoing_handovers.count)})`}
            desc={t("overview.transfersLast30", {
              count: formatNumber(data.ongoing_handovers.transfers_last_30_days),
            })}
          >
            {data.ongoing_handovers.items.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.ongoing_handovers.items.map((item) => (
                  <div key={item.user_id} className="py-3.5 text-sm">
                    <span className="font-medium text-gray-800 dark:text-white">{item.user_name}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {" "}
                      · {item.department_name} ·{" "}
                      {t("overview.transferred", { count: formatNumber(item.transferred_items) })} ·{" "}
                      {t("overview.remaining", { count: formatNumber(item.remaining_items) })}
                      {item.last_transfer_at && <> · {formatDate(item.last_transfer_at)}</>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ComponentCard>

          {/* Card 4 — most active tags + projects */}
          <ComponentCard title={t("overview.cards.mostActiveTags")}>
            {data.most_active_tags_projects.tags.length === 0 ? (
              empty
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {data.most_active_tags_projects.tags.map((tag) => (
                  <li
                    key={tag.id}
                    className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                  >
                    {tag.name} · {formatNumber(tag.count)}
                  </li>
                ))}
              </ul>
            )}
            <div>
              <h4 className="mb-3 text-base font-medium text-gray-800 dark:text-white/90">
                {t("overview.cards.mostActiveProjects")}
              </h4>
              {data.most_active_tags_projects.projects.length === 0 ? (
                empty
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.most_active_tags_projects.projects.map((project) => (
                    <div key={project.id} className="flex items-center gap-2 py-3 text-sm">
                      <span className="flex-1 font-medium text-gray-800 dark:text-white">
                        {project.name}
                      </span>
                      <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-theme-xs font-medium text-brand-500 dark:bg-brand-500/15 dark:text-brand-400">
                        {formatNumber(project.count)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ComponentCard>

          {/* Card 5 — most active users (names only) */}
          <ComponentCard title={t("overview.cards.mostActiveUsers")}>
            {data.most_active_users.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.most_active_users.map((user) => (
                  <div key={user.user_id} className="flex items-center gap-2 py-3 text-sm">
                    <span className="flex-1 font-medium text-gray-800 dark:text-white">
                      {user.full_name}
                    </span>
                    <span className="text-gray-500 dark:text-gray-400">
                      {formatNumber(user.actions)} {t("overview.actions")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ComponentCard>

          {/* Card 6 — files archived this month */}
          <ComponentCard
            title={`${t("overview.cards.filesArchivedThisMonth")} (${formatNumber(data.files_archived_this_month.count)})`}
          >
            {data.files_archived_this_month.items.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.files_archived_this_month.items.map((file) => (
                  <div key={file.id} className="flex flex-wrap items-center gap-2 py-3.5 text-sm">
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">
                      {file.name ?? t("overview.hiddenTitle")}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {file.department_name}
                      {file.archived_at && <> · {formatDate(file.archived_at)}</>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ComponentCard>
        </div>
      )}
    </div>
  );
}
