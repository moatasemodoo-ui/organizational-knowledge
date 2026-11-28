import { useNotificationPreferences, useUpdateNotificationPreferences } from "@/hooks/use-platform";
import { useNotifications } from "@/hooks/use-workflow";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/workflow";
import {
  ComponentCard,
  emptyStateClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";

/**
 * Module 9 — the notifications centre: my list (click-through to the
 * related item), mark read / mark all read, and my mute preferences.
 * Review + handover notifications are mandatory: their toggles are
 * disabled and the server refuses to mute them.
 */
export default function NotificationsPage() {
  const t = useTranslations("platform");
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const notifications = useNotifications();
  const preferences = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const open = async (item: NonNullable<typeof notifications.data>["items"][number]) => {
    if (!item.read_at) {
      await markNotificationRead(item.id);
      void refresh();
    }
    const data = (item.data ?? {}) as Record<string, unknown>;
    if (typeof data.document_id === "number") navigate(`/documents/${data.document_id}`);
    else if (typeof data.project_id === "number") navigate("/files");
    else if (item.type === "password_reset_requested") navigate("/admin/reset-requests");
    else if (item.type === "handover_received") navigate("/my-tasks");
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 [&>div]:mb-0">
          <PageBreadcrumb pageTitle={t("notifications.title")} />
        </div>
        <button
          type="button"
          className={`${secondaryBtnClass} h-11 px-4`}
          onClick={async () => {
            await markAllNotificationsRead();
            void refresh();
          }}
        >
          {t("notifications.markAllRead")}
        </button>
      </div>

      {notifications.data && notifications.data.items.length === 0 && (
        <div className={emptyStateClass}>{t("notifications.empty")}</div>
      )}

      {notifications.data && notifications.data.items.length > 0 && (
        <ComponentCard className="p-0">
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {notifications.data.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => void open(item)}
                  className={`flex w-full items-start gap-3 px-6 py-4 text-start transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02] ${
                    item.read_at ? "" : "bg-brand-50/40 dark:bg-brand-950/10"
                  }`}
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${item.read_at ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-500"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-sm text-gray-800 dark:text-white ${item.read_at ? "font-medium" : "font-semibold"}`}
                    >
                      {item.title}
                    </span>
                    {item.body && (
                      <span className="mt-0.5 block text-sm text-gray-500 dark:text-gray-400">{item.body}</span>
                    )}
                    <span className="mt-1 block text-xs text-gray-400">{formatDate(item.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ComponentCard>
      )}

      <div className="mt-6">
        <ComponentCard title={t("notifications.preferencesTitle")} desc={t("notifications.preferencesHint")}>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {(preferences.data ?? []).map((pref) => (
              <li key={pref.type} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-800 dark:text-white">
                    {t(`notifications.types.${pref.type}`)}
                  </span>
                  {pref.mandatory && (
                    <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-brand-50 px-2.5 text-xs font-medium text-brand-600 dark:bg-brand-950/40 dark:text-brand-300">
                      {t("notifications.mandatory")}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    type="button"
                    disabled={pref.mandatory || updatePreferences.isPending}
                    onClick={() => updatePreferences.mutate({ [pref.type]: !pref.muted })}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 ${
                      pref.muted ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-500"
                    }`}
                    aria-label={pref.type}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                        pref.muted ? "start-0.5" : "start-[22px]"
                      }`}
                    />
                  </button>
                  <span className="w-14 text-start text-xs font-medium text-gray-600 dark:text-gray-300">
                    {pref.muted ? t("notifications.muted") : t("notifications.on")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </ComponentCard>
      </div>
    </div>
  );
}
