"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";

export function ManagerOverridePinModal({
  open,
  title,
  subtitle,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  subtitle: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (pin: string, reason: string) => void;
}): ReactElement | null {
  const [pin, setPin] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const clean = pin.trim();
    if (!/^\d{4,6}$/.test(clean)) {
      setErr("Enter a valid 4-6 digit Manager Override PIN.");
      return;
    }
    setErr(null);
    onConfirm(clean, reason.trim());
  }

  return (
    <ResponsiveSheet
      open={open}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      closeDisabled={busy}
      variant="dialog"
      desktopWidthClass="md:max-w-sm"
    >
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
        <ResponsiveSheetBody className="space-y-3.5 text-xs">
          {err && (
            <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-medium text-destructive">
              {err}
            </p>
          )}
          <div>
            <label htmlFor="mgr-pin" className="mb-1 block font-semibold text-foreground">
              Manager Override PIN (4-6 digits) *
            </label>
            <input
              id="mgr-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3.5 py-2 font-mono text-base tracking-widest text-foreground"
            />
          </div>
          <div>
            <label htmlFor="mgr-rsn" className="mb-1 block font-semibold text-foreground">
              Override Reason
            </label>
            <input
              id="mgr-rsn"
              type="text"
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Same-day cash promise from owner"
              className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3.5 py-2 text-xs text-foreground"
            />
          </div>
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <button type="button" onClick={onClose} disabled={busy} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-muted px-4 text-xs font-semibold">
            Cancel
          </button>
          <button type="submit" disabled={busy || pin.length < 4} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-success px-4 text-xs font-semibold text-success-foreground disabled:opacity-50">
            {busy ? "Verifying..." : "Verify & Approve"}
          </button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
