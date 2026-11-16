import { redirect } from "next/navigation";
import { getServerSession, type HydratedSessionPayload } from "./session";

/**
 * Server-side route permission guard shared by `/admin`, `/company`, and `/portal`.
 */
export async function requirePageSession(
  requiredPermissions?: readonly string[],
  currentPath?: string
): Promise<HydratedSessionPayload> {
  const session = await getServerSession();
  if (!session) {
    redirect("/");
  }

  if (requiredPermissions && requiredPermissions.length > 0) {
    const permSet = new Set(session.permissions);
    const allowed = requiredPermissions.some((perm) => permSet.has(perm));
    if (!allowed) {
      const fallback =
        session.homeRoute && session.homeRoute !== currentPath
          ? session.homeRoute
          : "/unauthorized";
      redirect(fallback);
    }
  }

  return session;
}
