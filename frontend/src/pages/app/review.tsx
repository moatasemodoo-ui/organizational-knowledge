import { useAuth } from "@/contexts/auth-context";
import { useClaimDocument, useReviewQueue } from "@/hooks/use-workflow";
import { useTranslations } from "@/i18n";
import { workflowError } from "@/services/workflow";
import { useState } from "react";
import { Link } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Module 6 — the shared department review queue: documents I am
 * eligible to review (capability + department + clearance, not mine),
 * longest-waiting first. The first to claim decides alone.
 */
export default function ReviewPage() {
  const t = useTranslations("workflow");
  const { user } = useAuth();
  const queue = useReviewQueue();
  const claim = useClaimDocument();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("review.title")}</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("review.subtitle")}</p>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {error}
        </div>
      )}

      {queue.isLoading && <p className="mt-4 text-gray-500">…</p>}
      {queue.data && queue.data.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-500 dark:border-gray-700">
          {t("review.empty")}
        </p>
      )}
      <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
        {(queue.data ?? []).map((doc) => {
          const mine = doc.claimed_by === user?.id;
          return (
            <li key={doc.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <Link to={`/documents/${doc.id}`} className="font-medium text-gray-800 hover:text-brand-600 dark:text-white">
                  {doc.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                  <span>{t("review.author")}: {doc.author_name}</span>
                  <span>· {doc.department_name}</span>
                  <span>· {t("review.waiting", { days: doc.days_waiting })}</span>
                  {mine && (
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                      {t("review.claimedByMe")}
                    </span>
                  )}
                </div>
              </div>
              <LevelBadge level={doc.confidentiality_level} />
              {mine ? (
                <Link
                  to={`/documents/${doc.id}`}
                  className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600"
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
                  className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
                >
                  {t("review.claim")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
