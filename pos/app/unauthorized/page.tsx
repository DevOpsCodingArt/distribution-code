import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function UnauthorizedPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/unauthorized",
    screenId: "UNAUTHORIZED",
    requiredPermission: null,
    title: "Workspace Access Restricted",
    subtitle:
      "Your current store membership does not include an assigned screen permission. Contact your tenant owner or administrator.",
    highlights: [
      "Active session verified, zero screen permissions granted",
      "Request role or permission group assignment in RBAC settings",
      "Switch to another assigned store from the top workspace switcher",
      "Sign out safely if using a shared terminal",
    ],
  });
}
