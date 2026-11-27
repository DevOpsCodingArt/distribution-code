"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { abortAllWorkspaceFetches } from "./abort-registry";

const TenantIdContext = createContext<string>("default");

export function useWorkspaceTenantId(): string {
  return useContext(TenantIdContext);
}

function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 25_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: 1,
      },
    },
  });
}

export function AppQueryProvider({
  tenantId,
  children,
}: {
  tenantId: string;
  children: React.ReactNode;
}) {
  const [queryClient] = useState(createAppQueryClient);
  const prevTenantRef = useRef(tenantId);

  useEffect(() => {
    if (prevTenantRef.current !== tenantId) {
      prevTenantRef.current = tenantId;
      abortAllWorkspaceFetches();
      queryClient.clear();
    }
  }, [tenantId, queryClient]);

  return (
    <TenantIdContext.Provider value={tenantId}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </TenantIdContext.Provider>
  );
}
