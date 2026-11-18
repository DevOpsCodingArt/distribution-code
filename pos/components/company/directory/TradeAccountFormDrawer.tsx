"use client";

import { useState, type ReactElement } from "react";
import type {
  B2bBuyerTier,
  CustomerChannelType,
  RouteBeatDto,
  TradeAccountDto,
} from "@/lib/company/directory/types";
import { B2B_TIER_OPTIONS, CHANNEL_OPTIONS } from "./directory-client";
import { TradeCreditAndPortalFields } from "./TradeCreditAndPortalFields";
import { TradeIdentityFields } from "./TradeIdentityFields";

interface TradeAccountFormDrawerProps {
  open: boolean;
  editing: TradeAccountDto | null;
  beats: RouteBeatDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<void>;
}

export function TradeAccountFormDrawer({
  open,
  editing,
  beats,
  busy,
  onClose,
  onSubmit,
}: TradeAccountFormDrawerProps): ReactElement | null {
  const [customerCode, setCustomerCode] = useState(() => editing?.customerCode ?? "");
  const [shopOrBuyerName, setShopOrBuyerName] = useState(() => editing?.shopOrBuyerName ?? "");
  const [ownerContactName, setOwnerContactName] = useState(() => editing?.ownerContactName ?? "");
  const [phone, setPhone] = useState(() => editing?.phone ?? "");
  const [whatsappPhone, setWhatsappPhone] = useState(() => editing?.whatsappPhone ?? "");
  const [buyerTier, setBuyerTier] = useState<B2bBuyerTier>(() => editing?.buyerTier ?? "BUSINESS_RETAILER");
  const [channelType, setChannelType] = useState<CustomerChannelType>(
    () => editing?.channelType ?? "GENERAL_TRADE_KIRANA"
  );
  const [taxRegistrationNo, setTaxRegistrationNo] = useState(() => editing?.taxRegistrationNo ?? "");
  const [isTaxFiler, setIsTaxFiler] = useState(() => editing?.isTaxFiler ?? false);
  const [address, setAddress] = useState(() => editing?.address ?? "");
  const [beatId, setBeatId] = useState(() => editing?.assignedRouteBeatId ?? "");
  const [visitSeq, setVisitSeq] = useState(() => String(editing?.visitSequenceOrder ?? 1));
  const [allowCreditBilling, setAllowCreditBilling] = useState(() => editing?.allowCreditBilling ?? true);
  const [allowChequePayment, setAllowChequePayment] = useState(() => editing?.allowChequePayment ?? true);
  const [creditLimitAmount, setCreditLimitAmount] = useState(() => editing?.creditLimitAmount ?? "50000.00");
  const [agingDays, setAgingDays] = useState(() => String(editing?.creditAgingLimitDays ?? 15));
  const [maxOpenBills, setMaxOpenBills] = useState(() => String(editing?.maxOpenUnpaidBills ?? 3));
  const [returnCapPct, setReturnCapPct] = useState(() => editing?.maxAnnualDamageReturnPct ?? "1.50");
  const [hasBounceLock, setHasBounceLock] = useState(() => editing?.hasChequeBounceLock ?? false);
  const [isVerifiedActive, setIsVerifiedActive] = useState(() => editing?.isVerifiedActive ?? true);
  const [createPortalLogin, setCreatePortalLogin] = useState(false);
  const [portalPassword, setPortalPassword] = useState("");

  if (!open) return null;

  async function handleFormSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    await onSubmit(
      {
        ...(editing ? { id: editing.id } : {}),
        customerCode: customerCode.trim() || undefined,
        shopOrBuyerName,
        ownerContactName,
        phone,
        whatsappPhone,
        buyerTier,
        channelType,
        taxRegistrationNo,
        isTaxFiler,
        address,
        assignedRouteBeatId: beatId || null,
        visitSequenceOrder: visitSeq,
        allowCreditBilling,
        allowChequePayment,
        creditLimitAmount,
        creditAgingLimitDays: agingDays,
        maxOpenUnpaidBills: maxOpenBills,
        maxAnnualDamageReturnPct: returnCapPct,
        ...(editing ? { hasChequeBounceLock: hasBounceLock } : {}),
        isVerifiedActive,
        createPortalLogin,
        portalPassword,
      },
      Boolean(editing)
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/35">
      <div className="h-full w-full max-w-xl overflow-y-auto border-s border-border bg-card p-5 text-card-foreground">
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              {editing ? `Edit Trade Account — ${editing.customerCode}` : "Add Trade Account"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Register wholesale, retail, or institutional B2B buyer with credit rules &amp; beat assignment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-border bg-card-subtle px-2.5 py-1 text-xs font-semibold hover:bg-muted"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 text-xs">
          <TradeIdentityFields
            isEdit={Boolean(editing)}
            shopOrBuyerName={shopOrBuyerName}
            setShopOrBuyerName={setShopOrBuyerName}
            ownerContactName={ownerContactName}
            setOwnerContactName={setOwnerContactName}
            customerCode={customerCode}
            setCustomerCode={setCustomerCode}
            phone={phone}
            setPhone={setPhone}
            whatsappPhone={whatsappPhone}
            setWhatsappPhone={setWhatsappPhone}
            address={address}
            setAddress={setAddress}
          />

          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              2. Tier, Channel &amp; Territory
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="trd-tier" className="mb-1 block font-semibold text-muted-foreground">
                  Buyer Tier
                </label>
                <select
                  id="trd-tier"
                  value={buyerTier}
                  onChange={(e) => setBuyerTier(e.target.value as B2bBuyerTier)}
                  className="w-full rounded border border-input bg-background px-2.5 py-1.5"
                >
                  {B2B_TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trd-channel" className="mb-1 block font-semibold text-muted-foreground">
                  Channel Type
                </label>
                <select
                  id="trd-channel"
                  value={channelType}
                  onChange={(e) => setChannelType(e.target.value as CustomerChannelType)}
                  className="w-full rounded border border-input bg-background px-2.5 py-1.5"
                >
                  {CHANNEL_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trd-beat" className="mb-1 block font-semibold text-muted-foreground">
                  Assigned Route Beat
                </label>
                <select
                  id="trd-beat"
                  value={beatId}
                  onChange={(e) => setBeatId(e.target.value)}
                  className="w-full rounded border border-input bg-background px-2.5 py-1.5"
                >
                  <option value="">Unassigned</option>
                  {beats.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.beatCode} — {b.beatName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trd-seq" className="mb-1 block font-semibold text-muted-foreground">
                  Visit Sequence Order
                </label>
                <input
                  id="trd-seq"
                  type="number"
                  min={1}
                  value={visitSeq}
                  onChange={(e) => setVisitSeq(e.target.value)}
                  className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label htmlFor="trd-ntn" className="mb-1 block font-semibold text-muted-foreground">
                  NTN / Tax Reg #
                </label>
                <input
                  id="trd-ntn"
                  value={taxRegistrationNo}
                  onChange={(e) => setTaxRegistrationNo(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input
                  id="trd-filer"
                  type="checkbox"
                  checked={isTaxFiler}
                  onChange={(e) => setIsTaxFiler(e.target.checked)}
                />
                <label htmlFor="trd-filer" className="font-semibold text-foreground">
                  Registered Tax Filer
                </label>
              </div>
            </div>
          </div>

          <TradeCreditAndPortalFields
            isEdit={Boolean(editing)}
            hasPortalLogin={Boolean(editing?.hasPortalLogin)}
            creditLimitAmount={creditLimitAmount}
            setCreditLimitAmount={setCreditLimitAmount}
            agingDays={agingDays}
            setAgingDays={setAgingDays}
            maxOpenBills={maxOpenBills}
            setMaxOpenBills={setMaxOpenBills}
            returnCapPct={returnCapPct}
            setReturnCapPct={setReturnCapPct}
            allowCreditBilling={allowCreditBilling}
            setAllowCreditBilling={setAllowCreditBilling}
            allowChequePayment={allowChequePayment}
            setAllowChequePayment={setAllowChequePayment}
            isVerifiedActive={isVerifiedActive}
            setIsVerifiedActive={setIsVerifiedActive}
            hasBounceLock={hasBounceLock}
            setHasBounceLock={setHasBounceLock}
            createPortalLogin={createPortalLogin}
            setCreatePortalLogin={setCreatePortalLogin}
            portalPassword={portalPassword}
            setPortalPassword={setPortalPassword}
          />

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" onClick={onClose} className="rounded border border-border bg-muted px-3 py-1.5 font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {editing ? "Save Trade Account" : "Create Trade Account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
