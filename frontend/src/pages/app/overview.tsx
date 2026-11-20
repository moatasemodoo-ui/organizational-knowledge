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
 */
export default function OverviewPage() {
  const t = useTranslations("platform");
  const overview = useOverview();
  const { formatDate, formatNumber } = useFormat();
  const data = overview.data;

  const card =
    "rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900";
  const cardTitle = "mb-3 font-medium text-gray-800 dark:text-white";
  const empty = (
    <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.empty")}</p>
  );

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("overview.title")}</h1>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=pdf", "overview.pdf")}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          {t("overview.exportPdf")}
        </button>
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=xlsx", "overview.xlsx")}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          {t("overview.exportExcel")}
        </button>
      </div>
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{t("overview.subtitle")}</p>

      {overview.isLoading && <p className="text-gray-500">…</p>}

      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Card 1 — content by department */}
          <section className={card}>
            <h2 className={cardTitle}>{t("overview.cards.contentByDepartment")}</h2>
            {data.content_by_department.length === 0 ? (
              empty
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-gray-500 dark:text-gray-400">
                    <th className="pb-2 text-start font-medium"></th>
                    <th className="pb-2 text-start font-medium">{t("overview.notes")}</th>
                    <th className="pb-2 text-start font-medium">{t("overview.files")}</th>
                    <th className="pb-2 text-start font-medium">{t("overview.documents")}</th>
                    <th className="pb-2 text-start font-medium">{t("overview.total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.content_by_department.map((row) => (
                    <tr key={row.department_id} className="border-t border-gray-100 dark:border-gray-800">
                      <td className="py-2 font-medium text-gray-800 dark:text-white">{row.department_name}</td>
                      <td className="py-2">{formatNumber(row.notes)}</td>
                      <td className="py-2">{formatNumber(row.files)}</td>
                      <td className="py-2">{formatNumber(row.documents)}</td>
                      <td className="py-2 font-medium">{formatNumber(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Card 2 — documents in review */}
          <section className={card}>
            <h2 className={cardTitle}>
              {t("overview.cards.documentsInReview")} ({formatNumber(data.documents_in_review.count)})
            </h2>
            {data.documents_in_review.items.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.documents_in_review.items.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">
                      {doc.title ?? t("overview.hiddenTitle")}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {doc.department_name} · {t("overview.author")}: {doc.author_name} ·{" "}
                      {t("overview.daysWaiting", { days: formatNumber(doc.days_waiting) })}
                    </span>
                    <LevelBadge level={doc.confidentiality_level} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Card 3 — ongoing handovers */}
          <section className={card}>
            <h2 className={cardTitle}>
              {t("overview.cards.ongoingHandovers")} ({formatNumber(data.ongoing_handovers.count)})
            </h2>
            <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
              {t("overview.transfersLast30", { count: formatNumber(data.ongoing_handovers.transfers_last_30_days) })}
            </p>
            {data.ongoing_handovers.items.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.ongoing_handovers.items.map((item) => (
                  <li key={item.user_id} className="py-2 text-sm">
                    <span className="font-medium text-gray-800 dark:text-white">{item.user_name}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {" "}
                      · {item.department_name} · {t("overview.transferred", { count: formatNumber(item.transferred_items) })}{" "}
                      · {t("overview.remaining", { count: formatNumber(item.remaining_items) })}
                      {item.last_transfer_at && <> · {formatDate(item.last_transfer_at)}</>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Card 4 — most active tags + projects */}
          <section className={card}>
            <h2 className={cardTitle}>{t("overview.cards.mostActiveTags")}</h2>
            {data.most_active_tags_projects.tags.length === 0 ? (
              empty
            ) : (
              <ul className="mb-4 flex flex-wrap gap-2">
                {data.most_active_tags_projects.tags.map((tag) => (
                  <li
                    key={tag.id}
                    className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-200"
                  >
                    {tag.name} · {formatNumber(tag.count)}
                  </li>
                ))}
              </ul>
            )}
            <h2 className={cardTitle}>{t("overview.cards.mostActiveProjects")}</h2>
            {data.most_active_tags_projects.projects.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.most_active_tags_projects.projects.map((project) => (
                  <li key={project.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="flex-1 font-medium text-gray-800 dark:text-white">{project.name}</span>
                    <span className="text-gray-500 dark:text-gray-400">{formatNumber(project.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Card 5 — most active users (names only) */}
          <section className={card}>
            <h2 className={cardTitle}>{t("overview.cards.mostActiveUsers")}</h2>
            {data.most_active_users.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.most_active_users.map((user) => (
                  <li key={user.user_id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="flex-1 font-medium text-gray-800 dark:text-white">{user.full_name}</span>
                    <span className="text-gray-500 dark:text-gray-400">
                      {formatNumber(user.actions)} {t("overview.actions")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Card 6 — files archived this month */}
          <section className={card}>
            <h2 className={cardTitle}>
              {t("overview.cards.filesArchivedThisMonth")} ({formatNumber(data.files_archived_this_month.count)})
            </h2>
            {data.files_archived_this_month.items.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.files_archived_this_month.items.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">
                      {file.name ?? t("overview.hiddenTitle")}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {file.department_name}
                      {file.archived_at && <> · {formatDate(file.archived_at)}</>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
