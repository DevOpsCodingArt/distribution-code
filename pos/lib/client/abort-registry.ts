const inflightControllers = new Map<string, AbortController>();

export function beginAbortableScope(scope: string): AbortSignal {
  const existing = inflightControllers.get(scope);
  if (existing) {
    existing.abort();
  }
  const controller = new AbortController();
  inflightControllers.set(scope, controller);
  return controller.signal;
}

export function abortScope(scope: string): void {
  const existing = inflightControllers.get(scope);
  if (existing) {
    existing.abort();
    inflightControllers.delete(scope);
  }
}

export function abortAllWorkspaceFetches(): void {
  for (const controller of inflightControllers.values()) {
    controller.abort();
  }
  inflightControllers.clear();
}

export async function fetchApiWithAbort<T>(
  url: string,
  options: { scope?: string; signal?: AbortSignal } = {}
): Promise<T> {
  const signal = options.signal ?? (options.scope ? beginAbortableScope(options.scope) : undefined);
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  const json = (await res.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };
  if (!res.ok || !json.success || json.data === undefined) {
    throw new Error(json.error?.message ?? `Request failed (${res.status})`);
  }
  return json.data;
}
