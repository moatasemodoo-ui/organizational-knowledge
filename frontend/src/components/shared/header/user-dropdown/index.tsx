import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/contexts/preferences-context";
import { useTranslations } from "@/i18n";
import {
  ChevronDownIcon,
  GearIcon,
  InfoCircleIcon,
  LogOutIcon,
  UserCircleIcon,
} from "@/icons";
import { cn } from "@/utils";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

export default function UserDropdown() {
  const t = useTranslations("userDropdown");
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const { user, logout } = useAuth();
  const tp = useTranslations("platform");
  const { preferences, setPreferences } = usePreferences();

  const handleSignOut = async () => {
    setIsOpen(false);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger className="dropdown-toggle flex items-center gap-2.5 text-gray-700 dark:text-gray-200">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-brand-500 text-sm font-bold text-white dark:border-gray-800">
          {user?.full_name?.charAt(0) ?? "؟"}
        </span>

        <span className="hidden text-start md:block">
          <span className="block text-xs leading-tight font-semibold text-gray-800 dark:text-white">
            {user?.full_name ?? t("guest")}
          </span>
          {user?.username && (
            <span className="block text-[11px] text-gray-500 dark:text-gray-400">
              {user.username}
            </span>
          )}
        </span>

        <ChevronDownIcon
          className={cn(
            "size-4 text-gray-400 transition-transform duration-200",
            isOpen ? "rotate-180 text-brand-500" : "rotate-0",
          )}
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={12} className="w-[280px] p-3">
        <div className="px-1 pb-2">
          <span className="block truncate text-sm font-bold text-gray-800 dark:text-white">
            {user?.full_name ?? t("guest")}
          </span>
          <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">
            {t("usernameLabel")}: {user?.username ?? "—"}
          </span>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          render={<Link to="/settings" />}
          className="rounded-xl px-3 py-2 text-xs font-medium"
        >
          <UserCircleIcon className="size-5" />
          {t("editProfile")}
        </DropdownMenuItem>

        <DropdownMenuItem
          render={<Link to="/settings" />}
          className="rounded-xl px-3 py-2 text-xs font-medium"
        >
          <GearIcon className="size-5" />
          {t("accountSettings")}
        </DropdownMenuItem>

        <DropdownMenuItem
          render={<Link to="/settings" />}
          className="rounded-xl px-3 py-2 text-xs font-medium"
        >
          <InfoCircleIcon className="size-5" />
          {t("support")}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* Module 12 — my display preferences (calendar + numerals). */}
        <div className="px-2 py-2">
          <span className="mb-2 block text-xs font-medium text-gray-500 dark:text-gray-400">
            {tp("preferences.title")}
          </span>
          <label className="mb-2 block">
            <span className="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {tp("preferences.calendar")}
            </span>
            <select
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              value={preferences.date_calendar}
              onChange={(e) =>
                void setPreferences({ date_calendar: e.target.value as "gregorian" | "hijri" })
              }
            >
              <option value="gregorian">{tp("preferences.gregorian")}</option>
              <option value="hijri">{tp("preferences.hijri")}</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {tp("preferences.numerals")}
            </span>
            <select
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              value={preferences.numerals}
              onChange={(e) =>
                void setPreferences({ numerals: e.target.value as "western" | "eastern" })
              }
            >
              <option value="western">{tp("preferences.western")}</option>
              <option value="eastern">{tp("preferences.eastern")}</option>
            </select>
          </label>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          onClick={handleSignOut}
          className="rounded-xl px-3 py-2 text-xs font-semibold"
        >
          <LogOutIcon className="size-5" />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
