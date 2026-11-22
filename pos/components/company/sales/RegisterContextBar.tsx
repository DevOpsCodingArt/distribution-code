"use client";

import type { ReactElement } from "react";
import type {
  ActiveShiftDto,
  SalesPermissionsDto,
  ShopCardDto,
  ShopWorkspacePayload,
} from "@/lib/company/sales/sales-types";
import { computeCreditPct, formatRs, TIER_LABELS } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

export type ShopSubTab = "REGISTER" | "INVOICES";

function ShopIdentityCluster({
  shopData,
  onSwitchShop,
}: {
  shopData: ShopWorkspacePayload;
  onSwitchShop: () => void;
}): ReactElement {
  const shop = shopData.shop;
  const title = shopData.isWalkIn ? "Walk-In Cash Desk" : (shop?.shopOrBuyerName ?? "Shop");
  const tierLabel = shopData.isWalkIn ? "Strict MRP" : TIER_LABELS[shop!.buyerTier];

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={onSwitchShop}
        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
      >
        <SalesIcon name="arrowLeft" className="h-3.5 w-3.5" />
        Shops
        <kbd className="ml-0.5 rounded bg-kbd-bg px-1 py-0.5 font-mono text-[10px] text-kbd-foreground">Esc</kbd>
      </button>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="truncate text-base font-bold text-foreground">{title}</h1>
          <span className="rounded-full bg-primary-subtle px-2.5 py-0.5 text-[11px] font-semibold text-primary">{tierLabel}</span>
          {shop?.hasChequeBounceLock && (
            <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-bold text-destructive">
              Bounce Locked
            </span>
          )}
        </div>
        {shop && (
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            {shop.customerCode} · {shop.beatName ?? "No Beat"} · {shop.phone}
          </p>
        )}
      </div>
    </div>
  );
}

function ShopCreditStrip({ shop }: { shop: ShopCardDto }): ReactElement {
  const pct = computeCreditPct(shop.currentOutstandingBalance, shop.creditLimitAmount);
  return (
    <div className="flex flex-wrap items-center gap-4 border-y border-border-subtle py-2 xl:border-y-0 xl:py-0">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Khata Due</p>
        <p className="font-mono text-xs font-bold tabular-nums text-foreground">{formatRs(shop.currentOutstandingBalance)}</p>
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Avail Credit</p>
        <p className="font-mono text-xs font-bold tabular-nums text-primary">{formatRs(shop.availableCreditRs)}</p>
      </div>
      <div className="hidden w-20 sm:block">
        <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
          <span>Limit</span>
          <span>{pct}%</span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full ${pct >= 90 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

function RegisterBarActions({
  isWalkIn,
  invoiceCount,
  permissions,
  activeShift,
  subTab,
  onSelectTab,
  onOpenPay,
  onOpenShift,
}: {
  isWalkIn: boolean;
  invoiceCount: number;
  permissions: SalesPermissionsDto;
  activeShift: ActiveShiftDto | null;
  subTab: ShopSubTab;
  onSelectTab: (t: ShopSubTab) => void;
  onOpenPay: () => void;
  onOpenShift: () => void;
}): ReactElement {
  const shiftTone = activeShift
    ? "border-success-border bg-success-subtle text-success"
    : "border-border bg-background text-muted-foreground hover:text-foreground";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!isWalkIn && (
        <div className="flex items-center rounded-xl border border-border-subtle bg-card-subtle p-0.5 text-xs font-semibold">
          <button type="button" onClick={() => onSelectTab("REGISTER")} className={`rounded-lg px-3 py-1.5 transition ${subTab === "REGISTER" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
            Register
          </button>
          <button type="button" onClick={() => onSelectTab("INVOICES")} className={`rounded-lg px-3 py-1.5 transition ${subTab === "INVOICES" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
            Invoices ({invoiceCount})
          </button>
        </div>
      )}

      {!isWalkIn && permissions.canCollectKhata && (
        <button type="button" onClick={onOpenPay} className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle">
          + Payment
        </button>
      )}

      {permissions.canDeskBill && (
        <button type="button" onClick={onOpenShift} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${shiftTone}`}>
          <span className={`h-2 w-2 rounded-full ${activeShift ? "bg-success" : "bg-muted-foreground"}`} />
          {activeShift ? activeShift.shiftNumber : "Shift"}
        </button>
      )}
    </div>
  );
}

export function RegisterContextBar({
  shopData,
  permissions,
  activeShift,
  subTab,
  onSelectTab,
  onSwitchShop,
  onOpenPay,
  onOpenShift,
}: {
  shopData: ShopWorkspacePayload;
  permissions: SalesPermissionsDto;
  activeShift: ActiveShiftDto | null;
  subTab: ShopSubTab;
  onSelectTab: (t: ShopSubTab) => void;
  onSwitchShop: () => void;
  onOpenPay: () => void;
  onOpenShift: () => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-card px-4 py-3 shadow-sm xl:flex-row xl:items-center xl:justify-between">
      <ShopIdentityCluster shopData={shopData} onSwitchShop={onSwitchShop} />
      {shopData.shop && <ShopCreditStrip shop={shopData.shop} />}
      <RegisterBarActions
        isWalkIn={shopData.isWalkIn}
        invoiceCount={shopData.shopInvoices.length}
        permissions={permissions}
        activeShift={activeShift}
        subTab={subTab}
        onSelectTab={onSelectTab}
        onOpenPay={onOpenPay}
        onOpenShift={onOpenShift}
      />
    </div>
  );
}
