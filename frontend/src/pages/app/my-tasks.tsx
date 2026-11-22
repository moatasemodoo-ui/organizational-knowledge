import { ComponentCard } from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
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
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <PageBreadcrumb pageTitle={t("myTasks.title")} />

      {tasks.isLoading && <p className="text-center text-xs text-gray-400">…</p>}

      {data && (
        <div className="grid gap-6">
          {/* No prototype counterpart: composed from the prototype's
              ComponentCard + divide-list language so it reads native. */}
          <ComponentCard title={`${t("myTasks.reviewQueue")} (${data.review_queue.length})`} className="p-0">
            {data.review_queue.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-400">{t("myTasks.emptyReview")}</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.review_queue.map((item) => (
                  <li key={item.document_id} className="flex flex-wrap items-center gap-3 px-6 py-4 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                    <div className="min-w-0 flex-1">
                      <Link to={`/documents/${item.document_id}`} className="text-sm font-semibold text-gray-800 hover:text-brand-500 dark:text-white">
                        {item.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                        <span>{item.department_name}</span>
                        <span>· {t("myTasks.waiting", { days: item.days_waiting })}</span>
                        {item.claimed_by_me && (
                          <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-theme-xs font-medium text-brand-600 dark:bg-brand-950/40 dark:text-brand-300">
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
          </ComponentCard>

          <ComponentCard title={`${t("myTasks.myRejected")} (${data.my_rejected.length})`} className="p-0">
            {data.my_rejected.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-400">{t("myTasks.emptyRejected")}</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.my_rejected.map((item) => (
                  <li key={item.document_id} className="px-6 py-4 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                    <Link to={`/documents/${item.document_id}`} className="text-sm font-semibold text-gray-800 hover:text-brand-500 dark:text-white">
                      {item.title}
                    </Link>
                    <p className="mt-1 text-sm font-medium text-error-600 dark:text-error-500">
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
          </ComponentCard>

          <ComponentCard title={`${t("myTasks.handoversReceived")} (${data.handovers_received.length})`} className="p-0">
            {data.handovers_received.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-400">{t("myTasks.emptyHandovers")}</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.handovers_received.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 px-6 py-4 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-theme-xs font-medium text-gray-600 dark:bg-white/5 dark:text-white/80">
                      {t(`myTasks.itemTypes.${item.item_type}`)}
                    </span>
                    <span className="min-w-0 flex-1 text-sm font-semibold text-gray-800 dark:text-white">{item.item_title}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {t("myTasks.fromUser")}: {item.from_user_name} · {formatDate(item.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </ComponentCard>
        </div>
      )}
    </div>
  );
}
