import type { ReactElement } from "react";
import { LandingPage } from "@/components/landing/LandingPage";
import { getServerSession } from "@/lib/auth/session";

export default async function HomePage(): Promise<ReactElement> {
  const session = await getServerSession();
  const authenticatedLabel = session
    ? `${session.fullName} · ${session.activeTenantTradeName}`
    : null;

  return (
    <LandingPage
      authenticatedHomeRoute={session?.homeRoute ?? null}
      authenticatedLabel={authenticatedLabel}
    />
  );
}
