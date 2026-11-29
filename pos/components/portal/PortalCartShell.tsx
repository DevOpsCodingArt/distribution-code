"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactElement } from "react";
import type {
  PortalCartPayload,
  PortalPaymentMode,
  PortalUomLevel,
} from "@/lib/portal/portal-types";
import { toast } from "@/lib/ui/toast";
import { emitPortalCartCount, formatQty, formatRs, portalApi } from "./portal-api";

export function PortalCartShell({
  initialData,
}: {
  initialData: PortalCartPayload;
}): ReactElement {
  const router = useRouter();
  const [cart, setCart] = useState<PortalCartPayload>(initialData);
  const [paymentMode, setPaymentMode] = useState<PortalPaymentMode>(() =>
    initialData.canUseKhataCredit ? "KHATA_CREDIT" : "COD"
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    () => initialData.customer.address ?? ""
  );
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    emitPortalCartCount(cart.itemCount);
  }, [cart.itemCount]);

  async function updateLine(
    productId: string,
    uomLevel: PortalUomLevel,
    qty: number
  ): Promise<void> {
    setBusy(true);
    try {
      const next = await portalApi<PortalCartPayload>("/api/portal/cart", {
        method: "PUT",
        body: JSON.stringify({ productId, uomLevel, qty, mode: "SET" }),
      });
      setCart(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update cart.");
    } finally {
      setBusy(false);
    }
  }

  async function removeItem(itemId?: string): Promise<void> {
    setBusy(true);
    try {
      const url = itemId
        ? `/api/portal/cart?itemId=${encodeURIComponent(itemId)}`
        : "/api/portal/cart";
      const next = await portalApi<PortalCartPayload>(url, { method: "DELETE" });
      setCart(next);
      toast.info(itemId ? "Item removed from cart." : "Cart cleared.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update cart.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckout(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (cart.items.length === 0) return;
    setBusy(true);
    try {
      const res = await portalApi<{
        orderId: string;
        orderNumber: string;
        creditGateStatus: string;
        netPayableAmount: string;
      }>("/api/portal/checkout", {
        method: "POST",
        body: JSON.stringify({
          paymentMode,
          deliveryAddress,
          deliveryNotes,
        }),
      });
      emitPortalCartCount(0);
      if (res.creditGateStatus !== "PASSED") {
        toast.info(`Order ${res.orderNumber} reserved on Credit Hold for approval.`);
      } else {
        toast.success(`Order ${res.orderNumber} placed and stock reserved for 180 min!`);
      }
      router.push("/portal/orders");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Checkout failed.");
    } finally {
      setBusy(false);
    }
  }

  const hasShortage = cart.items.some((i) => !i.inStock);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
            Shopping Cart &amp; Checkout
          </h1>
          <p className="text-xs text-muted-foreground">
            Orders lock FEFO warehouse stock for 180 minutes pending dispatch.
          </p>
        </div>
        {cart.items.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void removeItem()}
            className="min-h-11 md:min-h-9 rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 text-xs font-semibold text-destructive disabled:opacity-50"
          >
            Clear Cart
          </button>
        )}
      </div>

      {cart.items.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center space-y-3">
          <p className="text-sm font-bold text-foreground">Your cart is empty</p>
          <p className="text-xs text-muted-foreground">
            Browse available products in the catalog and add quantities to place an order.
          </p>
          <Link
            href="/portal"
            className="inline-flex min-h-11 md:min-h-9 items-center rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-7">
            {cart.items.map((item) => {
              const curQty = Math.max(1, Number(item.qty) || 1);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-border-subtle bg-card p-3.5 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] text-muted-foreground">{item.skuCode}</p>
                      <h2 className="text-sm font-bold text-foreground">{item.productName}</h2>
                      <p className="text-xs text-muted-foreground">
                        {formatRs(item.unitPrice)} / {item.uomLevel.replaceAll("_", " ")} ·{" "}
                        {formatQty(item.orderedBaseQty)} base units
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-base font-bold text-foreground">
                      {formatRs(item.lineTotal)}
                    </p>
                  </div>

                  {!item.inStock && (
                    <p className="rounded-lg border border-destructive-border bg-destructive-subtle px-2.5 py-1.5 text-xs font-semibold text-destructive">
                      Only {formatQty(item.availableBaseQty)} base units available in stock. Reduce quantity to proceed.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
                    <div className="flex items-center rounded-xl border border-input bg-input-background">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateLine(item.productId, item.uomLevel, Math.max(0, curQty - 1))}
                        className="min-h-11 min-w-10 md:min-h-9 md:min-w-8 text-sm font-bold"
                      >
                        −
                      </button>
                      <span className="min-w-10 text-center font-mono text-xs font-bold">
                        {formatQty(item.qty)}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateLine(item.productId, item.uomLevel, curQty + 1)}
                        className="min-h-11 min-w-10 md:min-h-9 md:min-w-8 text-sm font-bold"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeItem(item.id)}
                      className="min-h-11 md:min-h-9 rounded-xl border border-border px-3 text-xs font-semibold text-destructive hover:bg-destructive-subtle"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => void handleCheckout(e)}
            className="h-fit space-y-4 rounded-2xl border border-border-subtle bg-card p-4 shadow-xs lg:col-span-5"
          >
            <h2 className="text-sm font-bold text-foreground">Order Summary &amp; Checkout</h2>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Items ({cart.itemCount})</span>
                <span className="font-mono font-semibold text-foreground">{formatRs(cart.subtotalAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-border-subtle pt-2 text-sm font-bold text-foreground">
                <span>Net Payable</span>
                <span className="font-mono text-primary">{formatRs(cart.netPayableAmount)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">Payment Mode</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode("COD")}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition ${
                    paymentMode === "COD"
                      ? "border-primary bg-primary-subtle text-primary"
                      : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  Cash on Delivery (COD)
                </button>
                {cart.canUseKhataCredit && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode("KHATA_CREDIT")}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition ${
                      paymentMode === "KHATA_CREDIT"
                        ? "border-primary bg-primary-subtle text-primary"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    Khata Credit
                  </button>
                )}
              </div>
            </div>

            {paymentMode === "KHATA_CREDIT" && (
              <div className="rounded-xl border border-border-subtle bg-card-subtle p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Credit Limit</span>
                  <span className="font-mono font-semibold">{formatRs(cart.customer.creditLimitAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Current Balance</span>
                  <span className="font-mono font-semibold">{formatRs(cart.customer.currentOutstandingBalance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Available Credit</span>
                  <span className="font-mono font-bold text-success">{formatRs(cart.customer.availableCreditAmount)}</span>
                </div>
              </div>
            )}

            {paymentMode === "KHATA_CREDIT" && cart.willTriggerCreditHold && cart.creditHoldReason && (
              <div
                role="alert"
                className="rounded-xl border border-warning-border bg-warning-subtle p-3 text-xs font-medium text-warning"
              >
                {cart.creditHoldReason}
              </div>
            )}

            <div className="space-y-2 text-xs">
              <div>
                <label htmlFor="portal-addr" className="mb-1 block font-semibold text-foreground">
                  Delivery Address
                </label>
                <textarea
                  id="portal-addr"
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Shop / home delivery address"
                  className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label htmlFor="portal-notes" className="mb-1 block font-semibold text-foreground">
                  Delivery Notes (Optional)
                </label>
                <input
                  id="portal-notes"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Gate timing, call before arrival..."
                  className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-xs text-foreground"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || hasShortage}
              className="min-h-11 w-full rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              {busy ? "Placing Order..." : `Confirm Order · ${formatRs(cart.netPayableAmount)}`}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
