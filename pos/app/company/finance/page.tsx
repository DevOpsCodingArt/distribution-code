import { Suspense, type ReactElement } from "react";
import { FinanceTreasuryShell } from "@/components/company/finance/FinanceTreasuryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  type FinanceTabScope,
  getFinanceWorkspaceData,
} from "@/lib/company/finance/finance-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

type FinanceInitialTab = "ROZNAMCHA" | "EXPENSES" | "PDC" | "EOD" | "COA";

function resolveFinanceTab(raw: string | undefined): {
  initialTab: FinanceInitialTab;
  queryTab: FinanceTabScope;
} {
  const upper = raw?.toUpperCase();
  if (upper === "PDC" || upper === "EOD" || upper === "COA") {
    return { initialTab: upper, queryTab: upper };
  }
  if (upper === "EXPENSES") {
    return { initialTab: "EXPENSES", queryTab: "ROZNAMCHA" };
  }
  return { initialTab: "ROZNAMCHA", queryTab: "ROZNAMCHA" };
}

async function FinanceWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): Promise<ReactElement> {
  const path = "/company/finance";
  const { initialData, initialTab } = await profileSsrPage(path, async () => {
    const [session, sp] = await Promise.all([
      requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
      searchParams,
    ]);
    const resolved = resolveFinanceTab(sp.tab);
    return {
      initialData: await getFinanceWorkspaceData(session, { tab: resolved.queryTab }),
      initialTab: resolved.initialTab,
    };
  });

  return <FinanceTreasuryShell initialData={initialData} initialTab={initialTab} />;
}

export default function CompanyFinancePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <FinanceWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
