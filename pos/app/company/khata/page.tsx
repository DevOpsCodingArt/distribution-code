import { Suspense, type ReactElement } from "react";
import { KhataLedgerShell } from "@/components/company/khata/KhataLedgerShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getKhataWorkspaceData,
  type KhataTabScope,
} from "@/lib/company/finance/khata-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

type KhataInitialTab = Exclude<KhataTabScope, "ALL">;

function resolveKhataTab(raw: string | undefined): KhataInitialTab {
  const upper = raw?.toUpperCase();
  if (upper === "SUPPLIERS" || upper === "PENDING" || upper === "CRATES") {
    return upper;
  }
  return "CUSTOMERS";
}

async function KhataWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): Promise<ReactElement> {
  const path = "/company/khata";
  const { initialData, initialTab } = await profileSsrPage(path, async () => {
    const [session, sp] = await Promise.all([
      requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
      searchParams,
    ]);
    const tab = resolveKhataTab(sp.tab);
    return {
      initialData: await getKhataWorkspaceData(session, { tab }),
      initialTab: tab,
    };
  });

  return <KhataLedgerShell initialData={initialData} initialTab={initialTab} />;
}

export default function CompanyKhataPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <KhataWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
