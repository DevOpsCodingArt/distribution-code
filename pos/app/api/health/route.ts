import { isTable } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import * as schema from "@/db/schema";
import { apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { getJwtSecretStatus } from "@/lib/auth/jwt";

const SCHEMA_TABLES_COUNT = Object.values(schema).filter((item) => isTable(item)).length;

export interface HealthStatusPayload {
  status: "OK";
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

  return apiSuccess<HealthStatusPayload>(
    {
      status: "OK",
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
}
