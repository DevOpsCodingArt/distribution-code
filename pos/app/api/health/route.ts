import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { apiSuccess, type ApiEnvelope } from "@/lib/api-response";

export interface HealthStatusPayload {
  status: "OK";
  architecture: "Next.js 16 Full-Stack + Drizzle ORM";
  schemaTablesCount: number;
  defaultThemeMode: "light";
  colorScheme: "Mercantile Ledger (Sovereign Sapphire & Archival Paper)";
  databaseConfigured: boolean;
}

export async function GET(): Promise<NextResponse<ApiEnvelope<HealthStatusPayload>>> {
  const reqHeaders = await headers();
  const tenantSlug = reqHeaders.get("x-tenant-slug") ?? "al-meezan";

  return apiSuccess<HealthStatusPayload>(
    {
      status: "OK",
      architecture: "Next.js 16 Full-Stack + Drizzle ORM",
      schemaTablesCount: 56,
      defaultThemeMode: "light",
      colorScheme: "Mercantile Ledger (Sovereign Sapphire & Archival Paper)",
      databaseConfigured: Boolean(process.env.DATABASE_URL),
    },
    200,
    tenantSlug
  );
}
