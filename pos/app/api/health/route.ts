import { isTable } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import * as schema from "@/db/schema";
import { apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { getJwtSecretStatus } from "@/lib/auth/jwt";

const SCHEMA_TABLES_COUNT = Object.values(schema).filter((item) => isTable(item)).length;
const APP_VERSION =
  process.env.NEXT_PUBLIC_APP_VERSION?.trim() ||
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ||
  "1.0.0";

export interface HealthStatusPayload {
  status: "OK";
  appVersion: string;
  minDesktopVersion: string;
  minMobileVersion: string;
  architecture: "Next.js 16 Full-Stack + Drizzle ORM";
  schemaTablesCount: number;
  defaultThemeMode: "light";
  colorScheme: "Mercantile Ledger (Sovereign Sapphire & Archival Paper)";
  databaseConfigured: boolean;
  jwtSecretStatus: "configured" | "placeholder_warning";
}

export async function GET(): Promise<NextResponse<ApiEnvelope<HealthStatusPayload>>> {
  const reqHeaders = await headers();
  const tenantSlug = reqHeaders.get("x-tenant-slug") ?? "al-meezan";

  const res = apiSuccess<HealthStatusPayload>(
    {
      status: "OK",
      appVersion: APP_VERSION,
      minDesktopVersion: "1.0.0",
      minMobileVersion: "1.0.0",
      architecture: "Next.js 16 Full-Stack + Drizzle ORM",
      schemaTablesCount: SCHEMA_TABLES_COUNT,
      defaultThemeMode: "light",
      colorScheme: "Mercantile Ledger (Sovereign Sapphire & Archival Paper)",
      databaseConfigured: Boolean(process.env.DATABASE_URL),
      jwtSecretStatus: getJwtSecretStatus(),
    },
    200,
    tenantSlug
  );
  res.headers.set("access-control-allow-origin", "*");
  return res;
}
