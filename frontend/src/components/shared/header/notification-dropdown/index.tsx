import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTranslations } from "@/i18n";
import { BellIcon, XIcon } from "@/icons";
import { useFormat } from "@/lib/format";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/workflow";
import { cn } from "@/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { Link, useNavigate } from "react-router";

/**
 * The header bell (Module 9): real notifications from GET /notifications,
 * polled every 30 seconds, with the unread count as the badge. Clicking
 * an item marks it read and goes to the related screen; "view all"
 * opens the notifications centre.
 */
export default function NotificationDropdown() {
  const t = useTranslations("header.notifications");
  const tp = useTranslations("platform");
  const { formatDate } = useFormat();
  const [isOpen, setIsOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: fetchNotifications,
    refetchInterval: 30_000,
  });
  const items = query.data?.items ?? [];
  const unread = query.data?.unread ?? 0;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const openItem = async (item: (typeof items)[number]) => {
    setIsOpen(false);
    if (!item.read_at) {
      await markNotificationRead(item.id);
      void refresh();
    }
    const data = (item.data ?? {}) as Record<string, unknown>;
    if (typeof data.document_id === "number") navigate(`/documents/${data.document_id}`);
    else if (item.type === "password_reset_requested") navigate("/admin/reset-requests");
    else if (item.type === "handover_received") navigate("/my-tasks");
    else navigate("/notifications");
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="dropdown-toggle relative flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 transition hover:bg-gray-50 hover:text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
            aria-label="Toggle notifications"
          >
            {unread > 0 && (
              <span className="absolute -top-1 -end-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-error-500 px-1 text-[10px] font-bold text-white">
                {unread}
              </span>
            )}
            <BellIcon className="size-5" />
          </button>
        }
      />

      <DropdownMenuContent
        align="end"
        sideOffset={12}
        className="w-87.5 overflow-hidden p-3 sm:w-[380px] dark:bg-gray-900"
      >
        <div className="mb-2 flex items-center justify-between border-b border-gray-100 px-1 pb-3 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <h5 className="text-sm font-bold text-gray-800 dark:text-gray-200">
              {t("title")}
            </h5>
            {unread > 0 && (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
                {unread}
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setIsOpen(false)}
            aria-label="Close notifications"
          >
            <XIcon className="size-5" />
          </Button>
        </div>

        <ScrollArea scrollbars="vertical" className="h-96">
          <div className="flex flex-col pe-2">
            {items.length === 0 && (
              <p className="p-4 text-center text-xs text-gray-400">
                {tp("notifications.empty")}
              </p>
            )}
            {items.slice(0, 10).map((item) => (
              <Fragment key={item.id}>
                <DropdownMenuItem
                  className={cn(
                    "flex items-start gap-3 rounded-xl p-2.5 transition hover:bg-gray-100 dark:hover:bg-white/5",
                    !item.read_at && "bg-brand-50/40 dark:bg-brand-950/20",
                  )}
                  onClick={() => void openItem(item)}
                >
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      item.read_at ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-500",
                    )}
                  />
                  <span className="block flex-1 text-start">
                    <span className="block text-xs font-semibold text-gray-800 dark:text-white">
                      {item.title}
                    </span>
                    {item.body && (
                      <span className="mt-0.5 block line-clamp-2 text-xs text-gray-500 dark:text-gray-400">
                        {item.body}
                      </span>
                    )}
                    <span className="mt-1 block text-[10px] text-gray-400">
                      {formatDate(item.created_at)}
                    </span>
                  </span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-0.5 bg-gray-100 last-of-type:hidden dark:bg-gray-800" />
              </Fragment>
            ))}
          </div>
        </ScrollArea>

        {unread > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 w-full"
            onClick={async () => {
              await markAllNotificationsRead();
              void refresh();
            }}
          >
            {tp("notifications.markAllRead")}
          </Button>
        )}

        <Button
          variant="outline"
          size="default"
          nativeButton={false}
          render={<Link to="/notifications" />}
          className="mt-2 w-full"
          onClick={() => setIsOpen(false)}
        >
          {t("viewAll")}
        </Button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
