"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import type { PortalAccountPayload } from "@/lib/portal/portal-types";
import { toast } from "@/lib/ui/toast";
import { portalApi } from "./portal-api";

export function PortalAccountShell({
  initialData,
}: {
  initialData: PortalAccountPayload;
}): ReactElement {
  const router = useRouter();
  const [data, setData] = useState<PortalAccountPayload>(initialData);
  const [ownerContactName, setOwnerContactName] = useState(
    () => initialData.customer.ownerContactName ?? ""
  );
  const [whatsappPhone, setWhatsappPhone] = useState(
    () => initialData.customer.whatsappPhone ?? ""
  );
  const [address, setAddress] = useState(() => initialData.customer.address ?? "");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await portalApi<PortalAccountPayload>("/api/portal/account", {
        method: "PATCH",
        body: JSON.stringify({ ownerContactName, whatsappPhone, address }),
      });
      setData(updated);
      toast.success("Delivery profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConnectStore(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy(true);
    try {
      const res = await portalApi<{ tenantId: string; tradeName: string; alreadyConnected: boolean }>(
        "/api/portal/account",
        {
          method: "POST",
          body: JSON.stringify({ inviteCode: inviteCode.trim() }),
        }
      );
      setInviteCode("");
      toast.success(
        res.alreadyConnected
          ? `Already connected to ${res.tradeName}.`
          : `Connected to ${res.tradeName}! Switch stores from the header.`
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not connect store.");
    } finally {
      setBusy(false);
    }
  }

  async function switchStore(tenantId: string): Promise<void> {
    setBusy(true);
    try {
      await portalApi("/api/auth/switch-tenant", {
        method: "POST",
        body: JSON.stringify({ tenantId }),
      });
      router.push("/portal");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch store.");
    } finally {
      setBusy(false);
    }
  }

  const c = data.customer;

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Account &amp; Connected Stores
        </h1>
        <p className="text-xs text-muted-foreground">
          Manage your delivery details, distributor contacts, and multi-store connections.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="space-y-3.5 rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">{c.shopOrBuyerName}</h2>
              <p className="font-mono text-muted-foreground">
                {c.customerCode} · {c.phone}{data.email ? ` · ${data.email}` : ""}
              </p>
            </div>
            <span className="rounded-full border border-primary/30 bg-primary-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
              {c.buyerTier.replaceAll("_", " ")}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="acc-owner" className="mb-1 block font-semibold text-foreground">
                Contact Name
              </label>
              <input
                id="acc-owner"
                value={ownerContactName}
                onChange={(e) => setOwnerContactName(e.target.value)}
                className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground"
              />
            </div>
            <div>
              <label htmlFor="acc-wa" className="mb-1 block font-semibold text-foreground">
                WhatsApp Number
              </label>
              <input
                id="acc-wa"
                type="tel"
                inputMode="tel"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 font-mono text-foreground"
              />
            </div>
          </div>

          <div>
            <label htmlFor="acc-addr" className="mb-1 block font-semibold text-foreground">
              Saved Delivery Address
            </label>
            <textarea
              id="acc-addr"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-foreground"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-11 md:min-h-9 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            {busy ? "Saving..." : "Save Delivery Details"}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-5">
          {c.isB2b && (
            <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-foreground">Claims &amp; Support</h2>
                <Link
                  href="/portal/claims"
                  className="min-h-10 md:min-h-8 inline-flex items-center rounded-xl bg-primary px-3.5 font-semibold text-primary-foreground"
                >
                  Open My Claims
                </Link>
              </div>
              {data.assignedOrderTaker ? (
                <div className="rounded-xl border border-border-subtle bg-card-subtle p-3 space-y-1">
                  <p className="font-semibold text-foreground">Assigned Order Taker: {data.assignedOrderTaker.fullName}</p>
                  <p className="font-mono text-muted-foreground">
                    {data.assignedOrderTaker.phone} · Beat {data.assignedOrderTaker.beatName}
                    {data.assignedOrderTaker.scheduledDay ? ` (${data.assignedOrderTaker.scheduledDay})` : ""}
                  </p>
                </div>
              ) : (
                <p className="text-muted-foreground">No field route beat assigned yet.</p>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs space-y-3">
            <h2 className="text-sm font-bold text-foreground">Connected Distributors ({data.connectedStores.length})</h2>
            <div className="space-y-2">
              {data.connectedStores.map((st) => (
                <div key={st.tenantId} className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-card-subtle px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-foreground">{st.tradeName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{st.tenantSlug}</p>
                  </div>
                  {st.isActive ? (
                    <span className="rounded-full border border-success-border bg-success-subtle px-2.5 py-0.5 text-[10px] font-bold text-success">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void switchStore(st.tenantId)}
                      className="min-h-10 md:min-h-8 rounded-xl border border-border bg-background px-3 font-semibold text-foreground"
                    >
                      Switch
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={(e) => void handleConnectStore(e)} className="border-t border-border-subtle pt-3 space-y-2">
              <label htmlFor="qr-code" className="block font-semibold text-foreground">
                Connect Another Store (QR / Invite Code)
              </label>
              <div className="flex gap-2">
                <input
                  id="qr-code"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="e.g. QR-ALMEEZAN-01"
                  className="min-h-11 md:min-h-9 flex-1 rounded-xl border border-input bg-input-background px-3 font-mono text-foreground"
                />
                <button
                  type="submit"
                  disabled={busy || !inviteCode.trim()}
                  className="min-h-11 md:min-h-9 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Connect
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
