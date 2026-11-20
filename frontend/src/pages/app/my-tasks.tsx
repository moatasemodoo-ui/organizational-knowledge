import { useMyTasks } from "@/hooks/use-workflow";
import { useFormat } from "@/lib/format";
import { useTranslations } from "@/i18n";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

/**
 * DL-07 — "مهامي": what waits for me, in one place — documents
 * waiting for my review, items I received through a handover, and my
 * own documents that came back with a rejection reason.
 */
export default function MyTasksPage() {
  const t = useTranslations("workflow");
  const { formatDate } = useFormat();
  const tasks = useMyTasks();
  const data = tasks.data;

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <h1 className="mb-5 text-2xl font-semibold text-gray-800 dark:text-white">{t("myTasks.title")}</h1>

      {tasks.isLoading && <p className="text-gray-500">…</p>}

      {data && (
        <div className="grid gap-6">
          <section>
            <h2 className="mb-2 font-medium text-gray-800 dark:text-white">
              {t("myTasks.reviewQueue")} ({data.review_queue.length})
            </h2>
            {data.review_queue.length === 0 ? (
              <p className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500 dark:border-gray-700">
                {t("myTasks.emptyReview")}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
                {data.review_queue.map((item) => (
                  <li key={item.document_id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <Link to={`/documents/${item.document_id}`} className="font-medium text-gray-800 hover:text-brand-600 dark:text-white">
                        {item.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                        <span>{item.department_name}</span>
                        <span>· {t("myTasks.waiting", { days: item.days_waiting })}</span>
                        {item.claimed_by_me && (
                          <span className="rounded-full bg-brand-100 px-2 py-0.5 font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                            {t("myTasks.claimedByMe")}
                          </span>
                        )}
                      </div>
                    </div>
                    <LevelBadge level={item.confidentiality_level} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-medium text-gray-800 dark:text-white">
              {t("myTasks.myRejected")} ({data.my_rejected.length})
            </h2>
            {data.my_rejected.length === 0 ? (
              <p className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500 dark:border-gray-700">
                {t("myTasks.emptyRejected")}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
                {data.my_rejected.map((item) => (
                  <li key={item.document_id} className="p-4">
                    <Link to={`/documents/${item.document_id}`} className="font-medium text-gray-800 hover:text-brand-600 dark:text-white">
                      {item.title}
                    </Link>
                    <p className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {item.rejection_reason}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {t("myTasks.rejectedBy")}: {item.decided_by_name}
                      {item.decided_at && <> · {formatDate(item.decided_at)}</>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-medium text-gray-800 dark:text-white">
              {t("myTasks.handoversReceived")} ({data.handovers_received.length})
            </h2>
            {data.handovers_received.length === 0 ? (
              <p className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500 dark:border-gray-700">
                {t("myTasks.emptyHandovers")}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
                {data.handovers_received.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 p-4">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                      {t(`myTasks.itemTypes.${item.item_type}`)}
                    </span>
                    <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">{item.item_title}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {t("myTasks.fromUser")}: {item.from_user_name} · {formatDate(item.created_at)}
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
