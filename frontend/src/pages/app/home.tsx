import { useHome } from "@/hooks/use-platform";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Home (Step 0): the landing page gives the six user journeys equal
 * entry — write a note, promote/review, files & archiving, search,
 * my tasks, manager overview — plus my recent notes and the counts
 * that need my attention. Visibility comes from the server (GET /home).
 */
export default function HomePage() {
  const t = useTranslations("platform");
  const home = useHome();
  const { formatDate, formatNumber } = useFormat();
  const data = home.data;

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">
        {data ? t("home.greeting", { name: data.user_name }) : "…"}
      </h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("home.subtitle")}</p>

      {data && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
            {data.journeys
              .filter((journey) => journey.visible)
              .map((journey) => (
                <Link
                  key={journey.key}
                  to={journey.path}
                  className="rounded-xl border border-gray-200 bg-white p-4 font-medium text-gray-800 transition hover:border-brand-400 hover:text-brand-700 dark:border-gray-800 dark:bg-gray-900 dark:text-white dark:hover:border-brand-500"
                >
                  {t(`home.journeys.${journey.key}`)}
                </Link>
              ))}
          </div>

          <div className="mt-6 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
              <div className="text-3xl font-semibold text-gray-800 dark:text-white">
                {formatNumber(data.counts.review_queue)}
              </div>
              <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("home.counts.reviewQueue")}</div>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
              <div className="text-3xl font-semibold text-gray-800 dark:text-white">
                {formatNumber(data.counts.unread_notifications)}
              </div>
              <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("home.counts.unreadNotifications")}</div>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
              <div className="text-3xl font-semibold text-gray-800 dark:text-white">
                {formatNumber(data.counts.my_rejected)}
              </div>
              <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("home.counts.myRejected")}</div>
            </div>
          </div>

          <h2 className="mt-8 mb-3 font-medium text-gray-800 dark:text-white">{t("home.recentNotes")}</h2>
          {data.recent_notes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500 dark:border-gray-700">
              {t("home.noRecentNotes")}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
              {data.recent_notes.map((note) => (
                <li key={note.id} className="flex flex-wrap items-center gap-3 p-4">
                  <Link
                    to={`/notes/${note.id}`}
                    className="min-w-0 flex-1 font-medium text-gray-800 hover:text-brand-600 dark:text-white"
                  >
                    {note.title}
                  </Link>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {note.department_name} · {formatDate(note.updated_at)}
                  </span>
                  <LevelBadge level={note.confidentiality_level} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
