"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactElement, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchApiWithAbort } from "@/lib/client/abort-registry";
import { useWorkspaceTenantId } from "@/lib/client/query-provider";
import { ROUTE_API_PREFETCH_MAP } from "@/lib/client/use-workspace-query";

interface IntentPrefetchLinkProps {
  href: string;
  className?: string;
  title?: string;
  ariaLabel?: string;
  onClick?: () => void;
  children: ReactNode;
}

const HOVER_DWELL_MS = 80;

export function IntentPrefetchLink({
  href,
  className,
  title,
  ariaLabel,
  onClick,
  children,
}: IntentPrefetchLinkProps): ReactElement {
  const router = useRouter();
  const queryClient = useQueryClient();
  const tenantId = useWorkspaceTenantId();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function runPrefetch(): void {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    router.prefetch(href);
    const apiUrl = ROUTE_API_PREFETCH_MAP[href];
    if (!apiUrl) return;
    void queryClient.prefetchQuery({
      queryKey: ["workspace", tenantId, apiUrl],
      queryFn: ({ signal }) => fetchApiWithAbort<unknown>(apiUrl, { signal }),
      staleTime: 25_000,
    });
  }

  function handleMouseEnter(): void {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(runPrefetch, HOVER_DWELL_MS);
  }

  function handleMouseLeave(): void {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  return (
    <Link
      href={href}
      prefetch={false}
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={runPrefetch}
      onBlur={handleMouseLeave}
      onPointerDown={runPrefetch}
      onTouchStart={runPrefetch}
      title={title}
      aria-label={ariaLabel}
      className={className}
    >
      {children}
    </Link>
  );
}
