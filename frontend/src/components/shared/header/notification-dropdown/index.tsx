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
          <Button
            variant="outline"
            size="icon-lg"
            className="relative"
            aria-label="Toggle notifications"
          >
            {unread > 0 && (
              <span className="absolute -top-1 inset-e-0 z-10 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[11px] font-semibold text-white">
                {unread}
              </span>
            )}
            <BellIcon className="size-auto!" />
          </Button>
        }
      />

      <DropdownMenuContent
        align="end"
        sideOffset={12}
        className="w-87.5 overflow-hidden p-3 sm:w-90.25 dark:bg-[#1E2635]"
      >
        <div className="flex items-center justify-between pb-3">
          <h5 className="text-title-sm font-semibold text-gray-800 dark:text-gray-200">
            {t("title")}
            {unread > 0 && <span className="ms-2 text-sm font-normal text-gray-500">({unread})</span>}
          </h5>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setIsOpen(false)}
            aria-label="Close notifications"
          >
            <XIcon className="size-5" />
          </Button>
        </div>

        <DropdownMenuSeparator className="my-0" />

        <ScrollArea scrollbars="vertical" className="h-96">
          <div className="flex flex-col pe-2">
            {items.length === 0 && (
              <p className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                {tp("notifications.empty")}
              </p>
            )}
            {items.slice(0, 10).map((item) => (
              <Fragment key={item.id}>
                <DropdownMenuItem
                  className="flex items-start gap-3 rounded-lg p-3 hover:bg-gray-100 dark:hover:bg-white/5"
                  onClick={() => void openItem(item)}
                >
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      item.read_at ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-500",
                    )}
                  />
                  <span className="block flex-1 text-start">
                    <span className="block text-sm font-medium text-gray-800 dark:text-white/90">
                      {item.title}
                    </span>
                    {item.body && (
                      <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                        {item.body}
                      </span>
                    )}
                    <span className="mt-1 block text-xs text-gray-400">
                      {formatDate(item.created_at)}
                    </span>
                  </span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-0.5 bg-gray-100 last-of-type:hidden dark:bg-gray-700" />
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
