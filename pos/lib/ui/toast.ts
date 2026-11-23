export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  action?: ToastAction;
  durationMs: number;
  createdAt: number;
}

export interface ToastOptions {
  description?: string;
  action?: ToastAction;
  durationMs?: number;
}

const MAX_TOASTS = 4;
const DEFAULT_DURATIONS: Record<ToastVariant, number> = {
  success: 4200,
  info: 4200,
  warning: 5500,
  error: 6500,
};

let seq = 0;
let items: ToastItem[] = [];
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit(): void {
  for (const fn of listeners) fn();
}

function clearToastTimer(id: string): void {
  const t = timers.get(id);
  if (t) {
    clearTimeout(t);
    timers.delete(id);
  }
}

function scheduleDismiss(id: string, ms: number): void {
  clearToastTimer(id);
  if (ms <= 0 || typeof window === "undefined") return;
  timers.set(
    id,
    setTimeout(() => {
      dismissToast(id);
    }, ms)
  );
}

export function dismissToast(id: string): void {
  clearToastTimer(id);
  const next = items.filter((t) => t.id !== id);
  if (next.length !== items.length) {
    items = next;
    emit();
  }
}

export function pauseToastTimer(id: string): void {
  clearToastTimer(id);
}

export function resumeToastTimer(id: string, remainingMs = 2200): void {
  const exists = items.some((t) => t.id === id);
  if (exists) scheduleDismiss(id, remainingMs);
}

export function pushToast(variant: ToastVariant, title: string, opts?: ToastOptions): string {
  const id = `t_${Date.now()}_${++seq}`;
  const durationMs = opts?.durationMs ?? DEFAULT_DURATIONS[variant];
  const entry: ToastItem = {
    id,
    variant,
    title,
    description: opts?.description,
    action: opts?.action,
    durationMs,
    createdAt: Date.now(),
  };

  const next = [...items, entry];
  while (next.length > MAX_TOASTS) {
    const dropped = next.shift();
    if (dropped) clearToastTimer(dropped.id);
  }
  items = next;
  emit();
  scheduleDismiss(id, durationMs);
  return id;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const EMPTY_TOASTS: ToastItem[] = [];

export function getToastSnapshot(): ToastItem[] {
  return items;
}

export function getServerToastSnapshot(): ToastItem[] {
  return EMPTY_TOASTS;
}

export const toast = {
  success: (title: string, opts?: ToastOptions): string => pushToast("success", title, opts),
  error: (title: string, opts?: ToastOptions): string => pushToast("error", title, opts),
  warning: (title: string, opts?: ToastOptions): string => pushToast("warning", title, opts),
  info: (title: string, opts?: ToastOptions): string => pushToast("info", title, opts),
  dismiss: dismissToast,
};
