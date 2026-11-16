import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { PortalShell } from "@/components/shell/PortalShell";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function UnauthorizedPage(): Promise<ReactElement> {
  const session = await requirePageSession(undefined, "/unauthorized");

  return (
    <PortalShell session={session} showNav={false}>
      <ModuleSectionFrame
        badge="ACCESS RESTRICTED"
        title="No Active Workspace Modules Assigned"
        description="Your account signed in, but this role or membership currently has no active screen permissions."
      />
    </PortalShell>
  );
}
