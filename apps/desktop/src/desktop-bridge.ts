export interface ThermalPrinterConfig {
  mode: "LAN_TCP_9100" | "OS_SPOOLER";
  host?: string;
  port?: number;
  printerName?: string;
}

interface TauriInvokeHandle {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getInvoke(): TauriInvokeHandle["invoke"] | null {
  const win = window as unknown as { __TAURI_INTERNALS__?: TauriInvokeHandle };
  return win.__TAURI_INTERNALS__?.invoke ?? null;
}

export async function getConfiguredWebOrigin(): Promise<string> {
  const invoke = getInvoke();
  if (!invoke) return "http://192.168.1.7:3000";
  return invoke<string>("get_web_origin");
}

export async function configureThermalPrinter(config: ThermalPrinterConfig): Promise<boolean> {
  const invoke = getInvoke();
  if (!invoke) return false;
  return invoke<boolean>("configure_thermal_printer", { config });
}

export async function listSystemPrinters(): Promise<string[]> {
  const invoke = getInvoke();
  if (!invoke) return [];
  return invoke<string[]>("list_printers");
}

export async function printEscPosReceipt(params: {
  title: string;
  textLines: string[];
  html?: string;
}): Promise<boolean> {
  const invoke = getInvoke();
  if (!invoke) return false;
  return invoke<boolean>("print_escpos_receipt", params);
}

/**
 * Prevents browser default actions (help/find/print dialogs) on POS hardware function
 * keys `F1–F10` so the Next.js POS register receives every keystroke cleanly.
 */
export function installPosShortcutPassthrough(): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (/^F([1-9]|10)$/.test(event.key)) {
      event.preventDefault();
    }
  };
  window.addEventListener("keydown", onKeyDown, { capture: true });
  return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
}
