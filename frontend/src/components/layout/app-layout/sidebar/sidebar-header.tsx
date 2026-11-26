import { SidebarHeader } from "@/components/ui/sidebar";
import { useTranslations } from "@/i18n";
import { cn } from "@/utils";
import { Link } from "react-router";

interface AppSidebarHeaderProps {
  showContent: boolean;
}

/**
 * Logo area mirroring the Term-1 prototype's sidebar header: a brand
 * tile beside the platform name, collapsing to the tile alone on the
 * icon rail.
 */
export default function AppSidebarHeader({
  showContent,
}: AppSidebarHeaderProps) {
  const t = useTranslations("auth");

  return (
    <SidebarHeader className="px-4 py-6">
      <Link
        to="/"
        className={cn(
          "flex items-center gap-2.5",
          !showContent ? "justify-center" : "justify-start px-2",
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-500 shadow-sm">
          <img src="/images/logo/logo-icon.svg" alt="" className="size-10" />
        </span>
        {showContent && (
          <span className="min-w-0">
            <span className="block text-sm leading-tight font-bold tracking-tight text-gray-900 dark:text-white">
              {t("appName")}
            </span>
          </span>
        )}
      </Link>
    </SidebarHeader>
  );
}
