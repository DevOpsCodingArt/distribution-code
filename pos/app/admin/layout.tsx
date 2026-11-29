import { redirect } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { AppSidebarShell } from "@/components/shell/AppSidebarShell";
import {
  ADMIN_SIDEBAR_TABS,
  filterVisibleSidebarTabs,
} from "@/config/sidebar-tabs";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}): Promise<ReactElement> {
  const session = await requirePageSession(["admin.manage_tenants"], "/admin");
  if (!session.isPlatformSuperAdmin) {
    redirect(session.homeRoute && !session.homeRoute.startsWith("/admin") ? session.homeRoute : "/unauthorized");
  }

  const visibleTabs = filterVisibleSidebarTabs(
    ADMIN_SIDEBAR_TABS,
    session.permissions
  );

  return (
    <AppSidebarShell
      session={session}
      shellTitle="SaaS Platform"
      tabs={visibleTabs}
    >
      {children}
    </AppSidebarShell>
  );
}
