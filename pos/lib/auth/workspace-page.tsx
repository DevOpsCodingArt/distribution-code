import { redirect } from "next/navigation";
import type { ReactElement } from "react";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import type { ScreenId } from "@/config/route-permissions";
import { getServerSession } from "./session";

export interface WorkspacePageConfig {
  path: string;
  screenId: ScreenId | "UNAUTHORIZED";
  requiredPermission: string | null;
  title: string;
  subtitle: string;
  highlights: readonly string[];
}

export async function renderGuardedWorkspacePage(
  config: WorkspacePageConfig
): Promise<ReactElement> {
  const session = await getServerSession();
  if (!session) {
    redirect("/");
  }

  if (
    config.requiredPermission &&
    !session.permissions.includes(config.requiredPermission)
  ) {
    const fallback =
      session.homeRoute && session.homeRoute !== config.path
        ? session.homeRoute
        : "/unauthorized";
    redirect(fallback);
  }

  return (
    <WorkspaceShell
      session={session}
      activePath={config.path}
      screenId={config.screenId}
      title={config.title}
      subtitle={config.subtitle}
      highlights={config.highlights}
    />
  );
}
