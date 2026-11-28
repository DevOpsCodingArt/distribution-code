"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchApiWithAbort } from "./abort-registry";
import { useWorkspaceTenantId } from "./query-provider";

export const ROUTE_API_PREFETCH_MAP: Record<string, string> = {
  "/company": "/api/company/dashboard?range=7D",
  "/company/sales": "/api/company/sales?tab=DESK",
  "/company/inventory": "/api/company/inventory/storefront?tab=CATALOG",
  "/company/retailers": "/api/company/directory/trade-accounts",
  "/company/end-users": "/api/company/directory/consumers",
  "/company/khata": "/api/company/khata?tab=CUSTOMERS",
  "/company/finance": "/api/company/finance?tab=ROZNAMCHA",
  "/company/staff": "/api/company/staff?tab=DIRECTORY",
  "/company/rbac": "/api/company/rbac?tab=GROUPS",
  "/company/logs": "/api/company/logs?tab=AUDIT",
  "/company/settings": "/api/company/settings?tab=PROFILE",
};

export function useWorkspaceQuery<T>({
  apiUrl,
  initialData,
}: {
  moduleKey?: string;
  apiUrl: string;
  initialData: T;
}) {
  const tenantId = useWorkspaceTenantId();
  const queryClient = useQueryClient();
  const queryKey = useMemo(
    () => ["workspace", tenantId, apiUrl] as const,
    [tenantId, apiUrl]
  );

  const query = useQuery<T>({
    queryKey,
    queryFn: ({ signal }) => fetchApiWithAbort<T>(apiUrl, { signal }),
    initialData,
    refetchOnMount: false,
  });

  const setData = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const isFullReplace = typeof updater !== "function";
      queryClient.setQueryData<T>(queryKey, (prev) => {
        const current = prev ?? initialData;
        return isFullReplace ? updater : (updater as (p: T) => T)(current);
      });
      if (isFullReplace) {
        void queryClient.invalidateQueries({
          queryKey: ["workspace", tenantId],
          predicate: (q) => q.queryKey[2] !== apiUrl,
          refetchType: "none",
        });
      }
    },
    [apiUrl, initialData, queryClient, queryKey, tenantId]
  );

  const refetchFresh = useCallback(async () => {
    const fresh = await fetchApiWithAbort<T>(apiUrl, { scope: `workspace:${apiUrl}` });
    queryClient.setQueryData<T>(queryKey, fresh);
    await queryClient.invalidateQueries({ queryKey: ["workspace", tenantId] });
    return fresh;
  }, [apiUrl, queryClient, queryKey, tenantId]);

  return {
    data: query.data ?? initialData,
    isFetching: query.isFetching,
    setData,
    refetchFresh,
  };
}
