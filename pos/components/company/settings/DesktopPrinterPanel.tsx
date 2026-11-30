"use client";

import { useEffect, useState, useSyncExternalStore, type ReactElement } from "react";
import {
  getDesktopPrinterConfig,
  isTauriDesktop,
  listDesktopPrinters,
  openDesktopCashDrawer,
  saveDesktopPrinterConfig,
  testDesktopThermalPrinter,
  type DesktopPrinterConfig,
} from "@/lib/native/native-bridge";
import { toast } from "@/lib/ui/toast";

const DEFAULT_CFG: DesktopPrinterConfig = {
  mode: "OS_SPOOLER",
  host: "",
  port: 9100,
  printerName: null,
  paperWidthMm: 80,
  openCashDrawer: false,
};

function subscribeNoop(): () => void {
  return () => {};
}

export function DesktopPrinterPanel(): ReactElement | null {
  const mountedInTauri = useSyncExternalStore(
    subscribeNoop,
    isTauriDesktop,
    () => false
  );
  const [cfg, setCfg] = useState<DesktopPrinterConfig>(DEFAULT_CFG);
  const [osPrinters, setOsPrinters] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!mountedInTauri) return;
    void Promise.all([getDesktopPrinterConfig(), listDesktopPrinters()]).then(
      ([loaded, printers]) => {
        if (loaded) setCfg(loaded);
        setOsPrinters(printers);
      }
    );
  }, [mountedInTauri]);

  if (!mountedInTauri) return null;

  async function handleSave(): Promise<void> {
    setBusy(true);
    const ok = await saveDesktopPrinterConfig(cfg);
    setBusy(false);
    if (ok) toast.success("Desktop thermal printer saved for this PC.");
    else toast.error("Failed to save desktop printer settings.");
  }

  async function handleTestPrint(): Promise<void> {
    setBusy(true);
    await saveDesktopPrinterConfig(cfg);
    const res = await testDesktopThermalPrinter();
    setBusy(false);
    if (res.ok) toast.success("Test slip sent to thermal printer.");
    else toast.error(res.error ?? "Test print failed.");
  }

  async function handleKickDrawer(): Promise<void> {
    setBusy(true);
    const res = await openDesktopCashDrawer();
    setBusy(false);
    if (res.ok) toast.success("Cash drawer pulse sent.");
    else toast.error(res.error ?? "Unable to open cash drawer.");
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-sm font-bold text-foreground">
          Desktop Terminal Hardware (Silent Thermal Printer &amp; Cash Drawer)
        </h2>
        <p className="text-xs text-muted-foreground">
          Saved locally on this POS PC for zero-dialog silent ESC/POS receipt printing.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="dt-mode" className="block text-xs font-semibold text-foreground mb-1">
            Connection Mode
          </label>
          <select
            id="dt-mode"
            value={cfg.mode}
            onChange={(e) =>
              setCfg((p) => ({
                ...p,
                mode: e.target.value === "LAN_TCP_9100" ? "LAN_TCP_9100" : "OS_SPOOLER",
              }))
            }
            className="min-h-10 w-full rounded-xl border border-input bg-input-background px-3 text-xs text-foreground"
          >
            <option value="LAN_TCP_9100">LAN / Ethernet ESC/POS (TCP :9100 Silent)</option>
            <option value="OS_SPOOLER">Windows OS Print Dialog (USB / A4)</option>
          </select>
        </div>

        <div>
          <label htmlFor="dt-width" className="block text-xs font-semibold text-foreground mb-1">
            Receipt Roll Width
          </label>
          <select
            id="dt-width"
            value={cfg.paperWidthMm}
            onChange={(e) =>
              setCfg((p) => ({ ...p, paperWidthMm: e.target.value === "58" ? 58 : 80 }))
            }
            className="min-h-10 w-full rounded-xl border border-input bg-input-background px-3 text-xs text-foreground"
          >
            <option value={80}>80mm Standard Thermal</option>
            <option value={58}>58mm Compact Thermal</option>
          </select>
        </div>

        {cfg.mode === "LAN_TCP_9100" ? (
          <>
            <div>
              <label htmlFor="dt-host" className="block text-xs font-semibold text-foreground mb-1">
                Printer IP Address
              </label>
              <input
                id="dt-host"
                type="text"
                placeholder="e.g. 192.168.1.50"
                value={cfg.host ?? ""}
                onChange={(e) => setCfg((p) => ({ ...p, host: e.target.value }))}
                className="min-h-10 w-full rounded-xl border border-input bg-input-background px-3 text-xs font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="dt-port" className="block text-xs font-semibold text-foreground mb-1">
                TCP Port
              </label>
              <input
                id="dt-port"
                type="number"
                inputMode="numeric"
                value={cfg.port ?? 9100}
                onChange={(e) => setCfg((p) => ({ ...p, port: Number(e.target.value) || 9100 }))}
                className="min-h-10 w-full rounded-xl border border-input bg-input-background px-3 text-xs font-mono text-foreground"
              />
            </div>
          </>
        ) : (
          <div className="sm:col-span-2">
            <label htmlFor="dt-os" className="block text-xs font-semibold text-foreground mb-1">
              Detected Windows Printers
            </label>
            <select
              id="dt-os"
              value={cfg.printerName ?? ""}
              onChange={(e) => setCfg((p) => ({ ...p, printerName: e.target.value || null }))}
              className="min-h-10 w-full rounded-xl border border-input bg-input-background px-3 text-xs text-foreground"
            >
              <option value="">System Default Printer</option>
              {osPrinters.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={cfg.openCashDrawer}
          onChange={(e) => setCfg((p) => ({ ...p, openCashDrawer: e.target.checked }))}
          className="accent-primary"
        />
        <span>Auto-open RJ11 cash drawer when printing counter receipts</span>
      </label>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSave()}
          className="min-h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          Save Printer
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleTestPrint()}
          className="min-h-10 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50 cursor-pointer"
        >
          Print Test Slip
        </button>
        {cfg.mode === "LAN_TCP_9100" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleKickDrawer()}
            className="min-h-10 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50 cursor-pointer"
          >
            Test Cash Drawer
          </button>
        )}
      </div>
    </div>
  );
}
