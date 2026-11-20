import { useNotificationPreferences, useUpdateNotificationPreferences } from "@/hooks/use-platform";
import { useNotifications } from "@/hooks/use-workflow";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/workflow";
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
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("notifications.title")}</h1>
        <span className="flex-1" />
        <button
          type="button"
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          onClick={async () => {
            await markAllNotificationsRead();
            void refresh();
          }}
        >
          {t("notifications.markAllRead")}
        </button>
      </div>

      {notifications.data && notifications.data.items.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500 dark:border-gray-700">
          {t("notifications.empty")}
        </p>
      )}

      {notifications.data && notifications.data.items.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
          {notifications.data.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void open(item)}
                className="flex w-full items-start gap-3 p-4 text-start hover:bg-gray-50 dark:hover:bg-gray-800/60"
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read_at ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-500"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-gray-800 dark:text-white">{item.title}</span>
                  {item.body && (
                    <span className="mt-0.5 block text-sm text-gray-500 dark:text-gray-400">{item.body}</span>
                  )}
                  <span className="mt-1 block text-xs text-gray-400">{formatDate(item.created_at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
        <h2 className="font-medium text-gray-800 dark:text-white">{t("notifications.preferencesTitle")}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("notifications.preferencesHint")}</p>
        <ul className="mt-4 divide-y divide-gray-100 dark:divide-gray-800">
          {(preferences.data ?? []).map((pref) => (
            <li key={pref.type} className="flex items-center gap-3 py-3">
              <span className="flex-1 text-sm text-gray-800 dark:text-white">
                {t(`notifications.types.${pref.type}`)}
                {pref.mandatory && (
                  <span className="ms-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                    {t("notifications.mandatory")}
                  </span>
                )}
              </span>
              <button
                type="button"
                disabled={pref.mandatory || updatePreferences.isPending}
                onClick={() =>
                  updatePreferences.mutate({ [pref.type]: !pref.muted })
                }
                className={`relative h-6 w-11 rounded-full transition disabled:opacity-40 ${
                  pref.muted ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-600"
                }`}
                aria-label={pref.type}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                    pref.muted ? "start-0.5" : "start-[22px]"
                  }`}
                />
              </button>
              <span className="w-12 text-xs text-gray-500 dark:text-gray-400">
                {pref.muted ? t("notifications.muted") : t("notifications.on")}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
