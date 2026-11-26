import { ComponentCard, StatCard } from "@/components/shared/component-card";
import { useHome } from "@/hooks/use-platform";
import { useTranslations } from "@/i18n";
import { AlertIcon, BellIcon, TaskIcon } from "@/icons";
import { useFormat } from "@/lib/format";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Home (Step 0): the landing page gives the six user journeys equal
 * entry — write a note, promote/review, files & archiving, search,
 * my tasks, manager overview — plus my recent notes and the counts
 * that need my attention. Visibility comes from the server (GET /home).
 *
 * Stage-2 re-skin: composition mirrors the prototype Dashboard —
 * gradient welcome banner, KPI stat cards, ComponentCard lists.
 * Presentation only; data and links are unchanged.
 */
export default function HomePage() {
  const t = useTranslations("platform");
  const home = useHome();
  const { formatDate, formatNumber } = useFormat();
  const data = home.data;

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      {/* Welcome banner (prototype Dashboard composition) */}
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-brand-600 to-brand-800 p-6 text-white shadow-sm">
        <h1 className="text-xl font-bold tracking-tight md:text-2xl">
          {data ? t("home.greeting", { name: data.user_name }) : "…"}
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-brand-100 md:text-sm">{t("home.subtitle")}</p>
      </div>

      {data && (
        <>
          {/* The six journeys, as prototype link cards */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {data.journeys
              .filter((journey) => journey.visible)
              .map((journey) => (
                <Link
                  key={journey.key}
                  to={journey.path}
                  className="group rounded-2xl border border-gray-200 bg-white p-5 text-sm font-semibold text-gray-800 shadow-xs transition hover:border-brand-400 hover:shadow-theme-md dark:border-gray-800 dark:bg-gray-900 dark:text-white dark:hover:border-brand-500"
                >
                  <span className="transition group-hover:text-brand-600 dark:group-hover:text-brand-400">
                    {t(`home.journeys.${journey.key}`)}
                  </span>
                </Link>
              ))}
          </div>

          {/* Attention counts, as prototype KPI cards */}
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              icon={<TaskIcon className="size-6" />}
              tone="warning"
              label={t("home.counts.reviewQueue")}
              value={formatNumber(data.counts.review_queue)}
            />
            <StatCard
              icon={<BellIcon className="size-6" />}
              tone="brand"
              label={t("home.counts.unreadNotifications")}
              value={formatNumber(data.counts.unread_notifications)}
            />
            <StatCard
              icon={<AlertIcon className="size-6" />}
              tone="error"
              label={t("home.counts.myRejected")}
              value={formatNumber(data.counts.my_rejected)}
            />
          </div>

          {/* Recent notes */}
          <div className="mt-6">
            <ComponentCard title={t("home.recentNotes")}>
              {data.recent_notes.length === 0 ? (
                <p className="py-6 text-center text-xs text-gray-400">{t("home.noRecentNotes")}</p>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.recent_notes.map((note) => (
                    <div key={note.id} className="flex flex-wrap items-center gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/notes/${note.id}`}
                          className="block truncate text-sm font-semibold text-gray-800 transition hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                        >
                          {note.title}
                        </Link>
                        <div className="mt-1 text-[11px] text-gray-400">
                          {note.department_name} · {formatDate(note.updated_at)}
                        </div>
                      </div>
                      <LevelBadge level={note.confidentiality_level} />
                    </div>
                  ))}
                </div>
              )}
            </ComponentCard>
          </div>
        </>
      )}
    </div>
  );
}
