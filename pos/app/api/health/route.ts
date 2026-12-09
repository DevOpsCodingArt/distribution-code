import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { pgClient } from "@/db/client";
import { apiSuccess, type ApiEnvelope } from "@/lib/api-response";

const APP_VERSION =
  process.env.NEXT_PUBLIC_APP_VERSION?.trim() ||
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ||
  "1.0.0";

const DB_PROBE_TIMEOUT_MS = 2_000;

export interface HealthStatusPayload {
  status: "OK" | "DEGRADED";
  appVersion: string;
  minDesktopVersion: string;
  minMobileVersion: string;
  databaseReachable: boolean;
}

async function checkDatabaseReachable(): Promise<boolean> {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_SESSION_URL) {
    return false;
  }
  try {
    const probe = pgClient.unsafe("/*typed_1rtt*/ SELECT 1", [], {
      prepare: false,
      simple: false,
    });
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("DB_PROBE_TIMEOUT")), DB_PROBE_TIMEOUT_MS);
    });
    await Promise.race([probe, timeout]);
    return true;
  } catch {
    return false;
  }
}

export async function GET(): Promise<NextResponse<ApiEnvelope<HealthStatusPayload>>> {
  const reqHeaders = await headers();
  const tenantSlug = reqHeaders.get("x-tenant-slug") ?? "al-meezan";
  const databaseReachable = await checkDatabaseReachable();

  const res = apiSuccess<HealthStatusPayload>(
    {
      status: databaseReachable ? "OK" : "DEGRADED",
      appVersion: APP_VERSION,
      minDesktopVersion: "1.0.0",
      minMobileVersion: "1.0.0",
      databaseReachable,
    },
    databaseReachable ? 200 : 503,
    tenantSlug
  );
  res.headers.set("cache-control", "no-store");
  res.headers.set("access-control-allow-origin", "*");
  return res;
}
