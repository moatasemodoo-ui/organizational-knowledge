import {
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useApproveResetRequest, useRejectResetRequest, useResetRequestsQuery } from "@/hooks/use-admin";
import { useTranslations } from "@/i18n";
import { useState } from "react";
import { TempPasswordBox } from "./shared";

/** Admin — Reset requests: pending username + name + phone requests, approve (issues a temp password, shown once) or reject. */
export default function ResetRequestsPage() {
  const t = useTranslations("admin");
  const tAuth = useTranslations("auth");
  const requestsQuery = useResetRequestsQuery();
  const approve = useApproveResetRequest();
  const reject = useRejectResetRequest();
  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);

  return (
    <div>
      <PageMeta title={`${t("resetRequestsTitle")} | ${tAuth("appName")}`} description={t("resetRequestsHint")} />
      <PageBreadcrumb pageTitle={t("resetRequestsTitle")} />

      {issued && <TempPasswordBox password={issued.password} username={issued.username} onDismiss={() => setIssued(null)} />}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t("resetRequestsHint")}</p>

        {requestsQuery.isLoading && <p className="text-center text-xs text-gray-400">{t("loading")}</p>}
        {requestsQuery.isError && <p className="text-sm font-medium text-error-600">{t("loadFailed")}</p>}
        {requestsQuery.data?.length === 0 && <p className="py-4 text-center text-xs text-gray-400">{t("noPendingRequests")}</p>}

        <div className="space-y-3">
          {(requestsQuery.data ?? []).map((request) => (
            <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 p-4 shadow-xs dark:border-gray-800">
              <div>
                <p className="text-sm font-semibold text-gray-800 dark:text-white">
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
                  className={primaryBtnClass}
                >
                  {t("approve")}
                </button>
                <button
                  type="button"
                  disabled={reject.isPending}
                  onClick={() => void reject.mutateAsync(request.id)}
                  className={secondaryBtnClass}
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
