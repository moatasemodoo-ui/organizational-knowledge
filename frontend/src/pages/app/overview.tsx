import { ComponentCard, secondaryBtnClass } from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { useOverview } from "@/hooks/use-platform";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { downloadExport } from "@/services/platform";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Module 10 — the manager Overview (RP-02.4): ONE page, SIX cards.
 * Every card header/action, count, and row is clickable and navigates
 * directly to the filtered underlying list inside the user's scope.
 */
export default function OverviewPage() {
  const t = useTranslations("platform");
  const overview = useOverview();
  const { formatDate, formatNumber } = useFormat();
  const data = overview.data;

  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const empty = <p className="py-4 text-center text-xs text-gray-400">{t("overview.empty")}</p>;
  const countLinkCls =
    "inline-flex items-center rounded-lg px-2 py-1 font-medium text-brand-600 transition hover:bg-brand-50 hover:underline dark:text-brand-400 dark:hover:bg-brand-950/30";
  const rowLinkCls =
    "flex flex-wrap items-center gap-2 rounded-xl px-2 py-3 text-sm transition hover:bg-gray-50 dark:hover:bg-white/[0.04]";

  return (
    <div>
      <PageBreadcrumb pageTitle={t("overview.title")} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.subtitle")}</p>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=pdf", "overview.pdf")}
          className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm`}
        >
          {t("overview.exportPdf")}
        </button>
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=xlsx", "overview.xlsx")}
          className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm`}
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
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400" />
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        <Link to="/notes" className="hover:text-brand-600 hover:underline">
                          {t("overview.notes")}
                        </Link>
                      </th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        <Link to="/files" className="hover:text-brand-600 hover:underline">
                          {t("overview.files")}
                        </Link>
                      </th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        <Link to="/documents" className="hover:text-brand-600 hover:underline">
                          {t("overview.documents")}
                        </Link>
                      </th>
                      <th className="px-4 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                        <Link to="/search" className="hover:text-brand-600 hover:underline">
                          {t("overview.total")}
                        </Link>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {data.content_by_department.map((row) => (
                      <tr key={row.department_id} className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-medium text-gray-800 dark:text-white">
                          <Link
                            to={`/search?department_id=${row.department_id}`}
                            className="hover:text-brand-600 hover:underline dark:hover:text-brand-400"
                          >
                            {row.department_name}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/notes?department_id=${row.department_id}`} className={countLinkCls}>
                            {formatNumber(row.notes)}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/files?department_id=${row.department_id}`} className={countLinkCls}>
                            {formatNumber(row.files)}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/documents?department_id=${row.department_id}`} className={countLinkCls}>
                            {formatNumber(row.documents)}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          <Link to={`/search?department_id=${row.department_id}`} className={countLinkCls}>
                            {formatNumber(row.total)}
                          </Link>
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
            <div className="mb-2 flex justify-end">
              <Link to="/documents?status=in_review" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                {t("overview.cards.documentsInReview")} →
              </Link>
            </div>
            {data.documents_in_review.items.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.documents_in_review.items.map((doc) => (
                  <Link
                    key={doc.id}
                    to={
                      doc.title
                        ? `/documents/${doc.id}`
                        : `/documents?status=in_review${doc.department_id ? `&department_id=${doc.department_id}` : ""}`
                    }
                    className={rowLinkCls}
                  >
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">
                      {doc.title ?? t("overview.hiddenTitle")}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {doc.department_name} · {t("overview.author")}: {doc.author_name} ·{" "}
                      {t("overview.daysWaiting", { days: formatNumber(doc.days_waiting) })}
                    </span>
                    <LevelBadge level={doc.confidentiality_level} />
                  </Link>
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
            <div className="mb-2 flex justify-end">
              <Link to="/handover" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                {t("overview.cards.ongoingHandovers")} →
              </Link>
            </div>
            {data.ongoing_handovers.items.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.ongoing_handovers.items.map((item) => (
                  <Link
                    key={item.user_id}
                    to={`/handover?from_user_id=${item.user_id}`}
                    className={rowLinkCls}
                  >
                    <span className="font-medium text-gray-800 dark:text-white">{item.user_name}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {" "}
                      · {item.department_name} ·{" "}
                      {t("overview.transferred", { count: formatNumber(item.transferred_items) })} ·{" "}
                      {t("overview.remaining", { count: formatNumber(item.remaining_items) })}
                      {item.last_transfer_at && <> · {formatDate(item.last_transfer_at)}</>}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </ComponentCard>

          {/* Card 4 — most active tags + projects */}
          <ComponentCard title={t("overview.cards.mostActiveTags")}>
            <div className="mb-2 flex justify-end">
              <Link to="/search" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                {t("overview.cards.mostActiveTags")} →
              </Link>
            </div>
            {data.most_active_tags_projects.tags.length === 0 ? (
              empty
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {data.most_active_tags_projects.tags.map((tag) => (
                  <li key={tag.id}>
                    <Link
                      to={`/search?tag=${encodeURIComponent(tag.name)}`}
                      className="inline-flex items-center rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-brand-50 hover:text-brand-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-brand-950/40 dark:hover:text-brand-300"
                    >
                      {tag.name} · {formatNumber(tag.count)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h4 className="text-base font-medium text-gray-800 dark:text-white/90">
                  {t("overview.cards.mostActiveProjects")}
                </h4>
                <Link to="/projects" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                  {t("overview.cards.mostActiveProjects")} →
                </Link>
              </div>
              {data.most_active_tags_projects.projects.length === 0 ? (
                empty
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.most_active_tags_projects.projects.map((project) => (
                    <Link
                      key={project.id}
                      to={`/projects/${project.id}`}
                      className={rowLinkCls}
                    >
                      <span className="flex-1 font-medium text-gray-800 dark:text-white">
                        {project.name}
                      </span>
                      <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-theme-xs font-medium text-brand-500 dark:bg-brand-500/15 dark:text-brand-400">
                        {formatNumber(project.count)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </ComponentCard>

          {/* Card 5 — most active users (names only -> filtered audit log) */}
          <ComponentCard title={t("overview.cards.mostActiveUsers")}>
            <div className="mb-2 flex justify-end">
              <Link to={`/admin/audit?from=${monthStart}`} className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                {t("overview.cards.mostActiveUsers")} →
              </Link>
            </div>
            {data.most_active_users.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.most_active_users.map((user) => (
                  <Link
                    key={user.user_id}
                    to={`/admin/audit?actor_id=${user.user_id}&from=${monthStart}`}
                    className={rowLinkCls}
                  >
                    <span className="flex-1 font-medium text-gray-800 dark:text-white">
                      {user.full_name}
                    </span>
                    <span className="text-brand-600 dark:text-brand-400">
                      {formatNumber(user.actions)} {t("overview.actions")}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </ComponentCard>

          {/* Card 6 — files archived this month */}
          <ComponentCard
            title={`${t("overview.cards.filesArchivedThisMonth")} (${formatNumber(data.files_archived_this_month.count)})`}
          >
            <div className="mb-2 flex justify-end">
              <Link to="/files?state=archived" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                {t("overview.cards.filesArchivedThisMonth")} →
              </Link>
            </div>
            {data.files_archived_this_month.items.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.files_archived_this_month.items.map((file) => (
                  <Link
                    key={file.id}
                    to={`/files?state=archived${file.department_id ? `&department_id=${file.department_id}` : ""}${file.name ? `&search=${encodeURIComponent(file.name)}` : ""}`}
                    className={rowLinkCls}
                  >
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">
                      {file.name ?? t("overview.hiddenTitle")}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {file.department_name}
                      {file.archived_at && <> · {formatDate(file.archived_at)}</>}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </ComponentCard>
        </div>
      )}
    </div>
  );
}
