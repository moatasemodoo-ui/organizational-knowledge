import AppHeader from "@/components/layout/app-layout/header";
import AppSidebar from "@/components/layout/app-layout/sidebar";
import { ScrollToTop } from "@/components/shared/scroll-to-top";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import React from "react";
import { Outlet } from "react-router";

export default function AppLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  // Route-specific styles for the main content container — same frame
  // as the Term-1 prototype's layout (centered 2xl column, p-4/md:p-6,
  // generous bottom padding).
  const getRouteSpecificStyles = () =>
    "p-4 mx-auto w-full max-w-(--breakpoint-2xl) md:p-6 pb-20";

  return (
    <SidebarProvider>
      <AppSidebar />

      <SidebarInset className="min-w-0 bg-gray-50/50 dark:bg-gray-950">
        <AppHeader />

        <div className={getRouteSpecificStyles()}>{children ?? <Outlet />}</div>
      </SidebarInset>
      <ScrollToTop />
    </SidebarProvider>
  );
}
