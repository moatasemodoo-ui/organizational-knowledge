import { useTranslations } from "@/i18n";
import { cn } from "@/utils";
import { Link } from "react-router";
import type { SubItem } from "./types";

interface SidebarSubmenuItemProps {
  subItem: SubItem;
  isActive: boolean;
}

/**
 * Submenu link styled after the Term-1 prototype's sidebar submenus:
 * small text, soft brand-tinted active background.
 */
export default function SidebarSubmenuItem({
  subItem,
  isActive,
}: SidebarSubmenuItemProps) {
  const t = useTranslations("sidebar");

  return (
    <li>
      <Link
        to={subItem.path}
        target={subItem.target}
        className={cn(
          "block rounded-lg px-3 py-1.5 text-xs transition",
          isActive
            ? "bg-brand-50/50 font-semibold text-brand-600 dark:bg-brand-900/20 dark:text-brand-400"
            : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white",
        )}
      >
        <span className="flex items-center gap-1">
          {t(`items.${subItem.key}`)}
          <span className="ms-auto flex items-center gap-1">
            {subItem.new && (
              <span
                className={cn(
                  "menu-dropdown-badge",
                  isActive
                    ? "menu-dropdown-badge-active"
                    : "menu-dropdown-badge-inactive",
                )}
              >
                {t("badges.new")}
              </span>
            )}
            {subItem.pro && (
              <span
                className={cn(
                  "menu-dropdown-badge-pro",
                  isActive
                    ? "menu-dropdown-badge-pro-active"
                    : "menu-dropdown-badge-pro-inactive",
                )}
              >
                {t("badges.pro")}
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}
