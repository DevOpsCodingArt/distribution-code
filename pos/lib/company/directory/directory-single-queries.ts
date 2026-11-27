import { and, eq } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import type {
  B2bBuyerTier,
  B2cBuyerTier,
  DirectConsumerDto,
  TradeAccountDto,
} from "./types";

export async function getSingleTradeAccountById(
  session: HydratedSessionPayload,
  customerId: string
): Promise<TradeAccountDto | null> {
  return withTenantRead(session.activeTenantId, async (rx) => {
    const [[c], portalRows] = await Promise.all([
      rx
        .select()
        .from(customers)
        .where(and(eq(customers.id, customerId), eq(customers.tenantId, session.activeTenantId)))
        .limit(1),
      rx
        .select({
          userId: globalUsers.id,
          email: globalUsers.email,
          avatarUrl: globalUsers.avatarUrl,
        })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(
          and(
            eq(tenantMemberships.tenantId, session.activeTenantId),
            eq(tenantMemberships.isActive, true),
            eq(tenantMemberships.linkedCustomerId, customerId)
          )
        )
        .limit(1),
    ]);
    if (!c) return null;
    const beat = c.assignedRouteBeatId
      ? (
          await rx
            .select({ beatCode: routeBeats.beatCode, beatName: routeBeats.beatName })
            .from(routeBeats)
            .where(and(eq(routeBeats.id, c.assignedRouteBeatId), eq(routeBeats.tenantId, session.activeTenantId)))
            .limit(1)
        )[0]
      : undefined;
    const portal = portalRows[0];
    return {
      id: c.id,
      customerCode: c.customerCode,
      shopOrBuyerName: c.shopOrBuyerName,
      ownerContactName: c.ownerContactName,
      phone: c.phone,
      whatsappPhone: c.whatsappPhone,
      buyerTier: c.buyerTier as B2bBuyerTier,
      channelType: c.channelType,
      taxRegistrationNo: c.taxRegistrationNo,
      isTaxFiler: c.isTaxFiler,
      address: c.address,
      assignedRouteBeatId: c.assignedRouteBeatId,
      routeBeatLabel: beat ? `${beat.beatCode} — ${beat.beatName}` : null,
      visitSequenceOrder: c.visitSequenceOrder,
      allowCreditBilling: c.allowCreditBilling,
      allowChequePayment: c.allowChequePayment,
      creditLimitAmount: c.creditLimitAmount,
      creditAgingLimitDays: c.creditAgingLimitDays,
      maxOpenUnpaidBills: c.maxOpenUnpaidBills,
      currentOutstandingBalance: c.currentOutstandingBalance,
      hasChequeBounceLock: c.hasChequeBounceLock,
      maxAnnualDamageReturnPct: c.maxAnnualDamageReturnPct,
      shopPhotoUrl: c.shopPhotoUrl,
      documentPhotoUrl: c.documentPhotoUrl,
      isVerifiedActive: c.isVerifiedActive,
      hasPortalLogin: Boolean(portal),
      portalUserId: portal?.userId ?? null,
      portalEmail: portal?.email ?? null,
      portalAvatarUrl: portal?.avatarUrl ?? null,
      createdAt: c.createdAt.toISOString(),
    };
  });
}

export async function getSingleConsumerById(
  session: HydratedSessionPayload,
  consumerId: string
): Promise<DirectConsumerDto | null> {
  return withTenantRead(session.activeTenantId, async (rx) => {
    const [[c], portalRows] = await Promise.all([
      rx
        .select()
        .from(customers)
        .where(and(eq(customers.id, consumerId), eq(customers.tenantId, session.activeTenantId)))
        .limit(1),
      rx
        .select({
          userId: globalUsers.id,
          email: globalUsers.email,
          avatarUrl: globalUsers.avatarUrl,
        })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(
          and(
            eq(tenantMemberships.tenantId, session.activeTenantId),
            eq(tenantMemberships.isActive, true),
            eq(tenantMemberships.linkedCustomerId, consumerId)
          )
        )
        .limit(1),
    ]);
    if (!c) return null;
    const portal = portalRows[0];
    return {
      id: c.id,
      customerCode: c.customerCode,
      fullName: c.shopOrBuyerName,
      phone: c.phone,
      whatsappPhone: c.whatsappPhone,
      buyerTier: c.buyerTier as B2cBuyerTier,
      address: c.address,
      taxRegistrationNo: c.taxRegistrationNo,
      isTaxFiler: c.isTaxFiler,
      allowCreditBilling: c.allowCreditBilling,
      allowChequePayment: c.allowChequePayment,
      creditLimitAmount: c.creditLimitAmount,
      creditAgingLimitDays: c.creditAgingLimitDays,
      maxOpenUnpaidBills: c.maxOpenUnpaidBills,
      currentOutstandingBalance: c.currentOutstandingBalance,
      hasChequeBounceLock: c.hasChequeBounceLock,
      maxAnnualDamageReturnPct: c.maxAnnualDamageReturnPct,
      loyaltyPointsBalance: c.loyaltyPointsBalance,
      photoUrl: c.shopPhotoUrl,
      documentPhotoUrl: c.documentPhotoUrl,
      isVerifiedActive: c.isVerifiedActive,
      hasPortalLogin: Boolean(portal),
      portalUserId: portal?.userId ?? null,
      portalEmail: portal?.email ?? null,
      portalAvatarUrl: portal?.avatarUrl ?? null,
      createdAt: c.createdAt.toISOString(),
    };
  });
}
