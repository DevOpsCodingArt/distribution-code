export interface ThermalPrinterConfig {
  mode: "LAN_TCP_9100" | "OS_SPOOLER";
  host?: string | null;
  port?: number | null;
  printerName?: string | null;
  paperWidthMm?: 80 | 58;
  openCashDrawer?: boolean;
}

interface TauriRuntimeInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauriInvoke(): TauriRuntimeInternals["invoke"] | null {
  const win = globalThis as unknown as { __TAURI_INTERNALS__?: TauriRuntimeInternals };
  return win.__TAURI_INTERNALS__?.invoke ?? null;
}

export async function getDesktopWebOrigin(): Promise<string> {
  const invoke = getTauriInvoke();
  if (!invoke) return "http://192.168.1.7:3000";
  return invoke<string>("get_web_origin");
}

export async function getDesktopThermalPrinter(): Promise<ThermalPrinterConfig | null> {
  const invoke = getTauriInvoke();
  if (!invoke) return null;
  return invoke<ThermalPrinterConfig>("get_thermal_printer_config");
}

export async function configureDesktopThermalPrinter(
  config: ThermalPrinterConfig
): Promise<boolean> {
  const invoke = getTauriInvoke();
  if (!invoke) return false;
  return invoke<boolean>("configure_thermal_printer", { config });
}

export async function listDesktopPrinters(): Promise<string[]> {
  const invoke = getTauriInvoke();
  if (!invoke) return [];
  return invoke<string[]>("list_printers");
}

export async function testDesktopThermalPrinter(): Promise<boolean> {
  const invoke = getTauriInvoke();
  if (!invoke) return false;
  return invoke<boolean>("test_thermal_printer");
}

export async function kickDesktopCashDrawer(): Promise<boolean> {
  const invoke = getTauriInvoke();
  if (!invoke) return false;
  return invoke<boolean>("open_cash_drawer");
}
