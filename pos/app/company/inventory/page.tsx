import { Suspense, type ReactElement } from "react";
import { StorefrontInventoryShell } from "@/components/company/inventory/StorefrontInventoryShell";
import type {
  ExpiryFilterMode,
  StockFilterMode,
} from "@/components/company/inventory/StorefrontHeaderAndMetrics";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

function resolveExpiryFilter(raw: string | undefined): ExpiryFilterMode {
  const upper = raw?.toUpperCase();
  if (upper === "SHORT" || upper === "EXPIRED" || upper === "LONG") return upper;
  return "ALL";
}

function resolveStockFilter(raw: string | undefined): StockFilterMode {
  const upper = raw?.toUpperCase();
  if (upper === "IN_STOCK" || upper === "OUT_OF_STOCK") return upper;
  return "ALL";
}

async function InventoryWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<{ expiry?: string; stock?: string }>;
}): Promise<ReactElement> {
  const path = "/company/inventory";
  const { initialData, initialExpiry, initialStock } = await profileSsrPage(path, async () => {
    const [session, sp] = await Promise.all([
      requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
      searchParams,
    ]);
    return {
      initialData: await getStorefrontInventoryData(session, { tab: "CATALOG" }),
      initialExpiry: resolveExpiryFilter(sp.expiry),
      initialStock: resolveStockFilter(sp.stock),
    };
  });

  return (
    <StorefrontInventoryShell
      initialData={initialData}
      initialExpiry={initialExpiry}
      initialStock={initialStock}
    />
  );
}

export default function CompanyInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ expiry?: string; stock?: string }>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <InventoryWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
