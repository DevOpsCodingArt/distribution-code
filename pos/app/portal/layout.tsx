import type { ReactElement, ReactNode } from "react";
import { PortalShell } from "@/components/shell/PortalShell";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal"
  );

  return <PortalShell session={session}>{children}</PortalShell>;
}
