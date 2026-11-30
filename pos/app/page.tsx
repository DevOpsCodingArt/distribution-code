import { redirect } from "next/navigation";
import type { ReactElement } from "react";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { warmDatabasePool } from "@/db/client";
import { getServerSession } from "@/lib/auth/session";

export default async function HomePage(): Promise<ReactElement> {
  warmDatabasePool();
  const session = await getServerSession();
  if (session?.homeRoute && session.homeRoute !== "/") {
    redirect(session.homeRoute);
  }

  return <LoginScreen />;
}
