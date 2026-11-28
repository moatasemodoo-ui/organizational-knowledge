import { Sidebar, SidebarContent, useSidebar } from "@/components/ui/sidebar";
import { useAuth } from "@/contexts/auth-context";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { navItems, othersItems, supportItems } from "./data";
import AppSidebarHeader from "./sidebar-header";
import SidebarNavGroup from "./sidebar-nav-group";
import type { MenuType, NavItem } from "./types";

const findMatchingSubmenu = (
  sections: { type: MenuType; labelKey: string; items: NavItem[] }[],
  path: string,
) => {
  for (const section of sections) {
    for (let index = 0; index < section.items.length; index++) {
      const nav = section.items[index];
      if (nav.subItems?.some((subItem) => subItem.path === path)) {
        return { type: section.type, index };
      }
    }
  }
  return null;
};

export default function AppSidebar() {
  const { open, isMobile, isHovered } = useSidebar();
  const { pathname } = useLocation();
  const { user, refreshUser } = useAuth();

  // Refresh user role/capabilities and validate session on every route switch.
  useEffect(() => {
    void refreshUser();
  }, [pathname, refreshUser]);

  // Items with `roles` are shown only to those base roles (the API
  // enforces the same rule — the sidebar only hides the link).
  const visible = (items: NavItem[]) =>
    items.filter((item) => !item.roles || (user && item.roles.includes(user.role)));

  const menuSections: { type: MenuType; labelKey: string; items: NavItem[] }[] = [
    { type: "main", labelKey: "groups.menu", items: visible(navItems) },
    { type: "support", labelKey: "groups.support", items: visible(supportItems) },
    { type: "others", labelKey: "groups.others", items: visible(othersItems) },
  ];

  const showContent = open || isHovered || isMobile;

  const [openSubmenu, setOpenSubmenu] = useState<{
    type: MenuType;
    index: number;
  } | null>(() => findMatchingSubmenu(menuSections, pathname));

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpenSubmenu(findMatchingSubmenu(menuSections, pathname));
  }

  const handleSubmenuToggle = (index: number, menuType: MenuType) => {
    setOpenSubmenu((prevOpenSubmenu) => {
      if (
        prevOpenSubmenu &&
        prevOpenSubmenu.type === menuType &&
        prevOpenSubmenu.index === index
      ) {
        return null;
      }
      return { type: menuType, index };
    });
  };

  const activeSections = menuSections.filter(
    (section) => section.items.length > 0,
  );

  return (
    <Sidebar side="left" collapsible="icon">
      <AppSidebarHeader showContent={showContent} />

      <SidebarContent className="overflow-y-auto px-4 duration-300 ease-linear">
        <nav className="mb-6">
          <div className="flex flex-col gap-6">
            {activeSections.map((section) => (
              <SidebarNavGroup
                key={section.type}
                labelKey={section.labelKey}
                menuType={section.type}
                items={section.items}
                openSubmenu={openSubmenu}
                showContent={showContent}
                pathname={pathname}
                onToggleSubmenu={handleSubmenuToggle}
              />
            ))}
          </div>
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
