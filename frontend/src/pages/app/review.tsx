import { useAuth } from "@/contexts/auth-context";
import { useClaimDocument, useReviewQueue } from "@/hooks/use-workflow";
import { useLocale, useTranslations } from "@/i18n";
import { localizeSystemName } from "@/lib/localize-system-text";
import { workflowError } from "@/services/workflow";
import { useState } from "react";
import { Link } from "react-router";
import {
  emptyStateClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { LevelBadge } from "./notes";

/**
 * Module 6 — the shared department review queue: documents I am
 * eligible to review (capability + department + clearance, not mine),
 * longest-waiting first. The first to claim decides alone.
 */
export default function ReviewPage() {
  const t = useTranslations("workflow");
  const locale = useLocale();
  const { user } = useAuth();
  const queue = useReviewQueue();
  const claim = useClaimDocument();
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <PageBreadcrumb pageTitle={t("review.title")} />
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{t("review.subtitle")}</p>

      {error && (
        <div className="mb-4 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
          {error}
        </div>
      )}

      {queue.isLoading && <p className="py-12 text-center text-xs text-gray-400">…</p>}
      {queue.data && queue.data.length === 0 && <p className={emptyStateClass}>{t("review.empty")}</p>}
      {queue.data && queue.data.length > 0 && (
        <div className={tableWrapClass}>
          <div className={tableScrollClass}>
            <table className="w-full">
              <tbody className={tbodyClass}>
                {queue.data.map((doc) => {
                  const mine = doc.claimed_by === user?.id;
                  return (
                    <tr key={doc.id} className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                      <td className={tdClass}>
                        <Link
                          to={`/documents/${doc.id}`}
                          className="text-sm font-semibold text-gray-800 transition hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                        >
                          {doc.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                          <span>{t("review.author")}: {localizeSystemName(doc.author_name, locale)}</span>
                          <span>· {doc.department_name}</span>
                          <span>· {t("review.waiting", { days: doc.days_waiting })}</span>
                          {mine && (
                            <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-theme-xs font-medium text-brand-500 dark:bg-brand-500/15 dark:text-brand-400">
                              {t("review.claimedByMe")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={tdClass}>
                        <LevelBadge level={doc.confidentiality_level} />
                      </td>
                      <td className={tdClass}>
                        {mine ? (
                          <Link
                            to={`/documents/${doc.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
                          >
                            {t("review.open")}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled={claim.isPending}
                            onClick={() => {
                              setError(null);
                              claim.mutate(
                                { id: doc.id, arg: undefined },
                                { onError: (e) => setError(workflowError(e).message) },
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-50"
                          >
                            {t("review.claim")}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
