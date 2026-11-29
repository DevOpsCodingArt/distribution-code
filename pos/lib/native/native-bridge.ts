"use client";

export interface NativeTauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

export interface NativeWebViewBridge {
  postMessage: (message: string) => void;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: NativeTauriInternals;
    ReactNativeWebView?: NativeWebViewBridge;
    __NEXAPOS_ON_BARCODE__?: (barcode: string) => void;
  }
}

export const BARCODE_SCAN_EVENT = "nexapos:barcode-scan";

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__?.invoke);
}

export function isMobileNativeShell(): boolean {
  return typeof window !== "undefined" && Boolean(window.ReactNativeWebView?.postMessage);
}

/**
 * Attempts silent native ESC/POS thermal or OS spooler printing when hosted inside
 * `apps/desktop` (Tauri v2). Returns `false` in standard browsers so iframe printing runs.
 */
export async function printReceiptNativeIfAvailable(params: {
  title: string;
  preset: "A4_PORTRAIT" | "THERMAL_80MM";
  html: string;
  plainText: string;
}): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  const invoke = window.__TAURI_INTERNALS__?.invoke;
  if (!invoke) return false;

  try {
    if (params.preset === "THERMAL_80MM") {
      const handled = await invoke<boolean>("print_escpos_receipt", {
        title: params.title,
        textLines: params.plainText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
        html: params.html,
      });
      return Boolean(handled);
    }
    const handled = await invoke<boolean>("print_receipt_html", {
      title: params.title,
      html: params.html,
    });
    return Boolean(handled);
  } catch {
    return false;
  }
}

/**
 * Registers the global barcode callback used by `apps/mobile` Expo Camera scanner
 * and dispatches a DOM event consumed by POS & Inventory search inputs.
 */
export function ensureNativeBarcodeReceiver(): void {
  if (typeof window === "undefined") return;
  if (!window.__NEXAPOS_ON_BARCODE__) {
    window.__NEXAPOS_ON_BARCODE__ = (rawCode: string): void => {
      const clean = String(rawCode ?? "").trim();
      if (!clean) return;
      window.dispatchEvent(new CustomEvent<string>(BARCODE_SCAN_EVENT, { detail: clean }));
    };
  }
}

export function subscribeNativeBarcodeScan(handler: (code: string) => void): () => void {
  if (typeof window === "undefined") return () => {};
  ensureNativeBarcodeReceiver();
  const listener = (ev: Event): void => {
    const detail = (ev as CustomEvent<string>).detail;
    if (typeof detail === "string" && detail.trim()) {
      handler(detail.trim());
    }
  };
  window.addEventListener(BARCODE_SCAN_EVENT, listener);
  return () => window.removeEventListener(BARCODE_SCAN_EVENT, listener);
}

export function requestNativeBarcodeScanner(): boolean {
  if (!isMobileNativeShell()) return false;
  window.ReactNativeWebView?.postMessage(JSON.stringify({ type: "OPEN_BARCODE_SCANNER" }));
  return true;
}

export function shareNativeInvoice(params: { title: string; url: string; text?: string }): boolean {
  if (!isMobileNativeShell()) return false;
  window.ReactNativeWebView?.postMessage(
    JSON.stringify({
      type: "SHARE_INVOICE",
      title: params.title,
      url: params.url,
      text: params.text ?? params.title,
    })
  );
  return true;
}
