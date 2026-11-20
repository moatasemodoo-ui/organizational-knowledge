import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useApproveResetRequest, useRejectResetRequest, useResetRequestsQuery } from "@/hooks/use-admin";
import { useTranslations } from "@/i18n";
import { useState } from "react";
import { TempPasswordBox } from "./shared";

/** Admin — Reset requests: pending username + name + phone requests, approve (issues a temp password, shown once) or reject. */
export default function ResetRequestsPage() {
  const t = useTranslations("admin");
  const requestsQuery = useResetRequestsQuery();
  const approve = useApproveResetRequest();
  const reject = useRejectResetRequest();
  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);

  return (
    <div>
      <PageMeta title={`${t("resetRequestsTitle")} | منصة المعرفة التنظيمية`} description={t("resetRequestsHint")} />
      <PageBreadcrumb pageTitle={t("resetRequestsTitle")} />

      {issued && <TempPasswordBox password={issued.password} username={issued.username} onDismiss={() => setIssued(null)} />}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t("resetRequestsHint")}</p>

        {requestsQuery.isLoading && <p className="text-sm text-gray-500">{t("loading")}</p>}
        {requestsQuery.isError && <p className="text-sm text-red-600">{t("loadFailed")}</p>}
        {requestsQuery.data?.length === 0 && <p className="text-sm text-gray-500">{t("noPendingRequests")}</p>}

        <div className="space-y-3">
          {(requestsQuery.data ?? []).map((request) => (
            <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <div>
                <p className="font-medium text-gray-800 dark:text-white">
                  {request.full_name} <span className="font-mono text-sm text-gray-500">({request.username})</span>
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {t("phone")}: <span className="font-mono" dir="ltr">{request.phone}</span>
                </p>
                <p className="text-xs text-gray-400">{new Date(request.created_at).toLocaleString()}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={approve.isPending}
                  onClick={() => void approve.mutateAsync(request.id).then((password) => setIssued({ username: request.username, password }))}
                  className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
                >
                  {t("approve")}
                </button>
                <button
                  type="button"
                  disabled={reject.isPending}
                  onClick={() => void reject.mutateAsync(request.id)}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-white/5"
                >
                  {t("reject")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
