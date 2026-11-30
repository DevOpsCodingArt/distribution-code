"use client";

export interface NativeTauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

export interface NativeWebViewBridge {
  postMessage: (message: string) => void;
}

export interface NativeGpsFix {
  ok: boolean;
  requestId?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number | null;
  error?: string;
}

export interface DesktopPrinterConfig {
  mode: "LAN_TCP_9100" | "OS_SPOOLER";
  host: string | null;
  port: number | null;
  printerName: string | null;
  paperWidthMm: 80 | 58;
  openCashDrawer: boolean;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: NativeTauriInternals;
    ReactNativeWebView?: NativeWebViewBridge;
    __NEXAPOS_ON_BARCODE__?: (barcode: string) => void;
    __NEXAPOS_ON_GPS__?: (payload: NativeGpsFix) => void;
  }
}

export const BARCODE_SCAN_EVENT = "nexapos:barcode-scan";
const GPS_EVENT = "nexapos:gps-result";

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__?.invoke);
}

export function isMobileNativeShell(): boolean {
  return typeof window !== "undefined" && Boolean(window.ReactNativeWebView?.postMessage);
}

export async function getDesktopPrinterConfig(): Promise<DesktopPrinterConfig | null> {
  if (!isTauriDesktop()) return null;
  try {
    const raw = await window.__TAURI_INTERNALS__?.invoke<Partial<DesktopPrinterConfig>>("get_thermal_printer_config");
    return {
      mode: raw?.mode === "LAN_TCP_9100" ? "LAN_TCP_9100" : "OS_SPOOLER",
      host: raw?.host ?? null,
      port: raw?.port ?? 9100,
      printerName: raw?.printerName ?? null,
      paperWidthMm: raw?.paperWidthMm === 58 ? 58 : 80,
      openCashDrawer: Boolean(raw?.openCashDrawer),
    };
  } catch {
    return null;
  }
}

export async function saveDesktopPrinterConfig(config: DesktopPrinterConfig): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    return Boolean(await window.__TAURI_INTERNALS__?.invoke<boolean>("configure_thermal_printer", { config }));
  } catch {
    return false;
  }
}

export async function listDesktopPrinters(): Promise<string[]> {
  if (!isTauriDesktop()) return [];
  try {
    return (await window.__TAURI_INTERNALS__?.invoke<string[]>("list_printers")) ?? [];
  } catch {
    return [];
  }
}

export async function testDesktopThermalPrinter(): Promise<{ ok: boolean; error?: string }> {
  if (!isTauriDesktop()) return { ok: false, error: "Not running inside Desktop Terminal." };
  try {
    const handled = await window.__TAURI_INTERNALS__?.invoke<boolean>("test_thermal_printer");
    return handled
      ? { ok: true }
      : { ok: false, error: "Switch mode to LAN TCP :9100 with a printer IP to run a raw ESC/POS test." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function openDesktopCashDrawer(): Promise<{ ok: boolean; error?: string }> {
  if (!isTauriDesktop()) return { ok: false, error: "Not running inside Desktop Terminal." };
  try {
    await window.__TAURI_INTERNALS__?.invoke<boolean>("open_cash_drawer");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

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

export async function requestNativeGpsLocation(timeoutMs = 10_000): Promise<NativeGpsFix> {
  if (typeof window === "undefined") return { ok: false, error: "Browser unavailable." };

  if (isMobileNativeShell()) {
    const requestId = `gps-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return new Promise<NativeGpsFix>((resolve) => {
      const timer = window.setTimeout(() => {
        cleanup();
        resolve({ ok: false, error: "GPS request timed out." });
      }, timeoutMs);

      const onResult = (fix: NativeGpsFix): void => {
        if (fix.requestId && fix.requestId !== requestId) return;
        cleanup();
        resolve(fix);
      };

      const onEvent = (ev: Event): void => onResult((ev as CustomEvent<NativeGpsFix>).detail);
      const prevCb = window.__NEXAPOS_ON_GPS__;
      window.__NEXAPOS_ON_GPS__ = (fix: NativeGpsFix): void => {
        onResult(fix);
        prevCb?.(fix);
      };
      window.addEventListener(GPS_EVENT, onEvent);

      function cleanup(): void {
        window.clearTimeout(timer);
        window.removeEventListener(GPS_EVENT, onEvent);
        window.__NEXAPOS_ON_GPS__ = prevCb;
      }

      window.ReactNativeWebView?.postMessage(
        JSON.stringify({ type: "REQUEST_GPS_COORDS", requestId })
      );
    });
  }

  if (!navigator.geolocation) {
    return { ok: false, error: "Geolocation is not supported on this device." };
  }

  return new Promise<NativeGpsFix>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          ok: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        }),
      (err) => resolve({ ok: false, error: err.message }),
      { enableHighAccuracy: true, timeout: timeoutMs }
    );
  });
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
