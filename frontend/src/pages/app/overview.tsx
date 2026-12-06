import { secondaryBtnClass } from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { useOverview } from "@/hooks/use-platform";
import { useLocale, useTranslations } from "@/i18n";
import {
  ArchiveIcon,
  ArrowLeftRightIcon,
  DocIcon,
  DownloadIcon,
  FolderIcon,
  GroupIcon,
  PieChartIcon,
  TagIcon,
} from "@/icons";
import { useFormat } from "@/lib/format";
import { localizeSystemName } from "@/lib/localize-system-text";
import { downloadExport } from "@/services/platform";
import type { ApexOptions } from "apexcharts";
import type { ReactNode } from "react";
import Chart from "react-apexcharts";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Local card container styled to match the prototype Reports layout without
 * modifying shared ComponentCard used across other pages.
 */
function OverviewCard({
  icon,
  iconTone,
  title,
  subtitle,
  statValue,
  headerAction,
  children,
}: {
  icon: ReactNode;
  iconTone: string;
  title: string;
  subtitle?: string;
  statValue?: ReactNode;
  headerAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-xs sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="mb-5 flex items-start justify-between gap-3 border-b border-gray-100 pb-4 dark:border-gray-800/80">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white/95">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs font-medium text-gray-500 dark:text-gray-400">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {statValue !== undefined && (
            <span className="text-2xl font-bold tracking-tight text-gray-900 tabular-nums sm:text-[28px] dark:text-white">
              {statValue}
            </span>
          )}
          {headerAction}
        </div>
      </div>
      <div className="flex flex-1 flex-col">{children}</div>
    </section>
  );
}

/**
 * Module 10 — the manager Overview (RP-02.4): ONE page, SIX cards.
 * Every card header/action, count, and row is clickable and navigates
 * directly to the filtered underlying list inside the user's scope.
 */
export default function OverviewPage() {
  const t = useTranslations("platform");
  const locale = useLocale();
  const overview = useOverview();
  const { formatDate, formatNumber } = useFormat();
  const data = overview.data;

  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const empty = (
    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50/50 px-4 py-8 text-center text-xs font-medium text-gray-400 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-500">
      {t("overview.empty")}
    </div>
  );
  const countLinkCls =
    "inline-flex items-center justify-center rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 tabular-nums transition hover:bg-brand-50 hover:underline dark:text-brand-400 dark:hover:bg-brand-950/30";
  const rowLinkCls =
    "flex flex-wrap items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition hover:bg-gray-50 dark:hover:bg-white/[0.04]";
  const headerLinkCls =
    "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-950/30";

  const deptTotals = (data?.content_by_department ?? []).reduce(
    (acc, row) => ({
      notes: acc.notes + row.notes,
      files: acc.files + row.files,
      documents: acc.documents + row.documents,
      total: acc.total + row.total,
    }),
    { notes: 0, files: 0, documents: 0, total: 0 },
  );

  const donutOptions: ApexOptions = {
    colors: ["#465FFF", "#0BA5EC", "#12B76A"],
    chart: {
      fontFamily: "var(--font-sans)",
      type: "donut",
      toolbar: { show: false },
    },
    labels: [t("overview.notes"), t("overview.files"), t("overview.documents")],
    legend: { show: false },
    dataLabels: { enabled: false },
    stroke: { width: 2, colors: ["transparent"] },
    plotOptions: {
      pie: {
        donut: {
          size: "72%",
          labels: {
            show: true,
            name: {
              show: true,
              fontSize: "13px",
              fontWeight: 600,
              color: "#667085",
              offsetY: -4,
            },
            value: {
              show: true,
              fontSize: "24px",
              fontWeight: 700,
              color: "#101828",
              offsetY: 4,
              formatter: (val: string) => formatNumber(Number(val)),
            },
            total: {
              show: true,
              label: t("overview.total"),
              fontSize: "13px",
              fontWeight: 600,
              color: "#667085",
              formatter: () => formatNumber(deptTotals.total),
            },
          },
        },
      },
    },
    tooltip: {
      y: { formatter: (val: number) => formatNumber(val) },
    },
  };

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
          <DownloadIcon className="size-4" />
          <span>{t("overview.exportPdf")}</span>
        </button>
        <button
          type="button"
          onClick={() => void downloadExport("/overview/export?format=xlsx", "overview.xlsx")}
          className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm`}
        >
          <DownloadIcon className="size-4" />
          <span>{t("overview.exportExcel")}</span>
        </button>
      </div>

      {overview.isLoading && <p className="text-gray-500">…</p>}

      {data && (
        <div className="grid gap-5 md:gap-6 lg:grid-cols-2">
          {/* Card 1 — content by department */}
          <OverviewCard
            icon={<PieChartIcon className="size-5" />}
            iconTone="bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400"
            title={t("overview.cards.contentByDepartment")}
            statValue={formatNumber(deptTotals.total)}
          >
            {data.content_by_department.length === 0 ? (
              empty
            ) : (
              <div className="flex flex-col gap-5">
                {deptTotals.total > 0 && (
                  <div className="grid grid-cols-1 items-center gap-4 border-b border-gray-100 pb-5 sm:grid-cols-[190px_1fr] dark:border-gray-800/80">
                    <div className="mx-auto w-[185px] shrink-0">
                      <Chart
                        options={donutOptions}
                        series={[deptTotals.notes, deptTotals.files, deptTotals.documents]}
                        type="donut"
                        height={190}
                      />
                    </div>
                    <div className="space-y-2.5">
                      <Link
                        to="/notes"
                        className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 transition hover:bg-gray-100 dark:bg-gray-800/60 dark:hover:bg-gray-800"
                      >
                        <span className="inline-flex h-6 items-center gap-2 rounded-full bg-brand-50 px-2.5 text-xs font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                          <span className="size-2 rounded-full bg-brand-500" />
                          {t("overview.notes")}
                        </span>
                        <span className="text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                          {formatNumber(deptTotals.notes)}
                        </span>
                      </Link>
                      <Link
                        to="/files"
                        className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 transition hover:bg-gray-100 dark:bg-gray-800/60 dark:hover:bg-gray-800"
                      >
                        <span className="inline-flex h-6 items-center gap-2 rounded-full bg-blue-light-50 px-2.5 text-xs font-medium text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-400">
                          <span className="size-2 rounded-full bg-blue-light-500" />
                          {t("overview.files")}
                        </span>
                        <span className="text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                          {formatNumber(deptTotals.files)}
                        </span>
                      </Link>
                      <Link
                        to="/documents"
                        className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 transition hover:bg-gray-100 dark:bg-gray-800/60 dark:hover:bg-gray-800"
                      >
                        <span className="inline-flex h-6 items-center gap-2 rounded-full bg-success-50 px-2.5 text-xs font-medium text-success-700 dark:bg-success-500/15 dark:text-success-400">
                          <span className="size-2 rounded-full bg-success-500" />
                          {t("overview.documents")}
                        </span>
                        <span className="text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                          {formatNumber(deptTotals.documents)}
                        </span>
                      </Link>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 bg-gray-50/70 dark:border-gray-800 dark:bg-gray-800/40">
                        <th className="rounded-s-lg px-3 py-2.5 text-start text-theme-xs font-semibold text-gray-500 dark:text-gray-400" />
                        <th className="px-3 py-2.5 text-start text-theme-xs font-semibold text-gray-500 dark:text-gray-400">
                          <Link to="/notes" className="hover:text-brand-600 hover:underline">
                            {t("overview.notes")}
                          </Link>
                        </th>
                        <th className="px-3 py-2.5 text-start text-theme-xs font-semibold text-gray-500 dark:text-gray-400">
                          <Link to="/files" className="hover:text-brand-600 hover:underline">
                            {t("overview.files")}
                          </Link>
                        </th>
                        <th className="px-3 py-2.5 text-start text-theme-xs font-semibold text-gray-500 dark:text-gray-400">
                          <Link to="/documents" className="hover:text-brand-600 hover:underline">
                            {t("overview.documents")}
                          </Link>
                        </th>
                        <th className="rounded-e-lg px-3 py-2.5 text-start text-theme-xs font-semibold text-gray-500 dark:text-gray-400">
                          <Link to="/search" className="hover:text-brand-600 hover:underline">
                            {t("overview.total")}
                          </Link>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {data.content_by_department.map((row) => (
                        <tr key={row.department_id} className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                          <td className="px-3 py-2.5 font-medium text-gray-800 dark:text-white">
                            <Link
                              to={`/search?department_id=${row.department_id}`}
                              className="hover:text-brand-600 hover:underline dark:hover:text-brand-400"
                            >
                              {row.department_name}
                            </Link>
                          </td>
                          <td className="px-2 py-2">
                            <Link to={`/notes?department_id=${row.department_id}`} className={countLinkCls}>
                              {formatNumber(row.notes)}
                            </Link>
                          </td>
                          <td className="px-2 py-2">
                            <Link to={`/files?department_id=${row.department_id}`} className={countLinkCls}>
                              {formatNumber(row.files)}
                            </Link>
                          </td>
                          <td className="px-2 py-2">
                            <Link to={`/documents?department_id=${row.department_id}`} className={countLinkCls}>
                              {formatNumber(row.documents)}
                            </Link>
                          </td>
                          <td className="px-2 py-2 font-semibold">
                            <Link to={`/search?department_id=${row.department_id}`} className={countLinkCls}>
                              {formatNumber(row.total)}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </OverviewCard>

          {/* Card 2 — documents in review */}
          <OverviewCard
            icon={<DocIcon className="size-5" />}
            iconTone="bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400"
            title={t("overview.cards.documentsInReview")}
            statValue={formatNumber(data.documents_in_review.count)}
            headerAction={
              <Link to="/documents?status=in_review" className={headerLinkCls}>
                <span>{t("overview.cards.documentsInReview")}</span>
                <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            }
          >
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
                    className={`${rowLinkCls} justify-between`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-gray-800 dark:text-white">
                        {doc.title ?? t("overview.hiddenTitle")}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                        {doc.department_name} · {t("overview.author")}: {localizeSystemName(doc.author_name, locale)} ·{" "}
                        {t("overview.daysWaiting", { days: formatNumber(doc.days_waiting) })}
                      </span>
                    </div>
                    <LevelBadge level={doc.confidentiality_level} />
                  </Link>
                ))}
              </div>
            )}
          </OverviewCard>

          {/* Card 3 — ongoing handovers */}
          <OverviewCard
            icon={<ArrowLeftRightIcon className="size-5" />}
            iconTone="bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-400"
            title={t("overview.cards.ongoingHandovers")}
            subtitle={t("overview.transfersLast30", {
              count: formatNumber(data.ongoing_handovers.transfers_last_30_days),
            })}
            statValue={formatNumber(data.ongoing_handovers.count)}
            headerAction={
              <Link to="/handover" className={headerLinkCls}>
                <span>{t("overview.cards.ongoingHandovers")}</span>
                <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            }
          >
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
                    <span className="font-medium text-gray-800 dark:text-white">
                      {localizeSystemName(item.user_name, locale)}
                    </span>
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
          </OverviewCard>

          {/* Card 4 — most active tags + projects */}
          <OverviewCard
            icon={<TagIcon className="size-5" />}
            iconTone="bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400"
            title={t("overview.cards.mostActiveTags")}
            headerAction={
              <Link to="/search" className={headerLinkCls}>
                <span>{t("overview.cards.mostActiveTags")}</span>
                <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            }
          >
            {data.most_active_tags_projects.tags.length === 0 ? (
              empty
            ) : (
              <ul className="flex flex-wrap gap-2">
                {data.most_active_tags_projects.tags.map((tag) => (
                  <li key={tag.id}>
                    <Link
                      to={`/search?tag=${encodeURIComponent(tag.name)}`}
                      className="inline-flex h-8 items-center gap-2 rounded-xl border border-gray-200 bg-gray-50/70 px-3 text-xs font-medium text-gray-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600 dark:border-gray-800 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:border-brand-700 dark:hover:bg-brand-950/40 dark:hover:text-brand-300"
                    >
                      <span>{tag.name}</span>
                      <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold text-gray-600 tabular-nums shadow-2xs dark:bg-gray-900 dark:text-gray-300">
                        {formatNumber(tag.count)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 border-t border-gray-100 pt-5 dark:border-gray-800/80">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-400">
                    <FolderIcon className="size-4" />
                  </span>
                  <h4 className="text-base font-semibold text-gray-900 dark:text-white/90">
                    {t("overview.cards.mostActiveProjects")}
                  </h4>
                </div>
                <Link to="/projects" className={headerLinkCls}>
                  <span>{t("overview.cards.mostActiveProjects")}</span>
                  <span className="inline-block rtl:rotate-180">→</span>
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
                      <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-brand-50 px-2.5 text-xs font-semibold text-brand-600 tabular-nums dark:bg-brand-500/15 dark:text-brand-400">
                        {formatNumber(project.count)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </OverviewCard>

          {/* Card 5 — most active users (names only -> filtered audit log) */}
          <OverviewCard
            icon={<GroupIcon className="size-5" />}
            iconTone="bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500"
            title={t("overview.cards.mostActiveUsers")}
            headerAction={
              <Link to={`/admin/audit?from=${monthStart}`} className={headerLinkCls}>
                <span>{t("overview.cards.mostActiveUsers")}</span>
                <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            }
          >
            {data.most_active_users.length === 0 ? (
              empty
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.most_active_users.map((user) => {
                  const displayName = localizeSystemName(user.full_name, locale);
                  return (
                    <Link
                      key={user.user_id}
                      to={`/admin/audit?actor_id=${user.user_id}&from=${monthStart}`}
                      className={rowLinkCls}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                        {displayName.charAt(0)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-gray-800 dark:text-white">
                        {displayName}
                      </span>
                      <span className="inline-flex h-6 items-center rounded-full bg-gray-100 px-2.5 text-xs font-semibold text-brand-600 tabular-nums dark:bg-gray-800 dark:text-brand-400">
                        {formatNumber(user.actions)} {t("overview.actions")}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </OverviewCard>

          {/* Card 6 — files archived this month */}
          <OverviewCard
            icon={<ArchiveIcon className="size-5" />}
            iconTone="bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-400"
            title={t("overview.cards.filesArchivedThisMonth")}
            statValue={formatNumber(data.files_archived_this_month.count)}
            headerAction={
              <Link to="/files?state=archived" className={headerLinkCls}>
                <span>{t("overview.cards.filesArchivedThisMonth")}</span>
                <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            }
          >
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
                    <div className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-gray-800 dark:text-white">
                        {file.name ?? t("overview.hiddenTitle")}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                        {file.department_name}
                        {file.archived_at && <> · {formatDate(file.archived_at)}</>}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </OverviewCard>
        </div>
      )}
    </div>
  );
}
