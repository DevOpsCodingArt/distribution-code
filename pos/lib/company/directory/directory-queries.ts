import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getSingleConsumerById, getSingleTradeAccountById } from "./directory-single-queries";
import type {
  B2bBuyerTier,
  B2cBuyerTier,
  ConsumersDirectoryPayload,
  TradeDirectoryPayload,
} from "./types";
import { assertManageB2bPermission, assertManageB2cPermission } from "./validators";

export { getSingleConsumerById, getSingleTradeAccountById };

const B2B_TIER_LIST = [
  "BUSINESS_RETAILER",
  "WHOLESALER",
  "SUB_DISTRIBUTOR",
  "INSTITUTIONAL",
] as const;

const B2C_TIER_LIST = ["END_USER_MRP", "VIP_MEMBER"] as const;

interface PortalLinkInfo {
  userId: string;
  email: string | null;
  avatarUrl: string | null;
}

export async function listTradeDirectoryData(
  session: HydratedSessionPayload
): Promise<TradeDirectoryPayload> {
  assertManageB2bPermission(session);

  return withTenantRead(session.activeTenantId, async (rx) => {
    const [accountRows, beatRows, branchRows, staffRows, portalLinks] = await Promise.all([
      rx
        .select()
        .from(customers)
        .where(and(eq(customers.tenantId, session.activeTenantId), inArray(customers.buyerTier, [...B2B_TIER_LIST])))
        .orderBy(desc(customers.createdAt))
        .limit(300),
      rx.select().from(routeBeats).where(eq(routeBeats.tenantId, session.activeTenantId)).orderBy(asc(routeBeats.beatCode)),
      rx
        .select({ id: tenantBranches.id, branchCode: tenantBranches.branchCode, branchName: tenantBranches.branchName })
        .from(tenantBranches)
        .where(and(eq(tenantBranches.tenantId, session.activeTenantId), eq(tenantBranches.isActive, true)))
        .orderBy(asc(tenantBranches.branchCode)),
      rx
        .select({
          id: globalUsers.id,
          fullName: globalUsers.fullName,
          employeeCode: tenantMemberships.employeeCode,
          roleType: tenantMemberships.roleType,
        })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.isActive, true))),
      rx
        .select({
          linkedCustomerId: tenantMemberships.linkedCustomerId,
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
            isNotNull(tenantMemberships.linkedCustomerId)
          )
        ),
    ]);

    const beatMap = new Map(beatRows.map((b) => [b.id, b]));
    const branchMap = new Map(branchRows.map((br) => [br.id, br.branchName]));
    const staffMap = new Map(staffRows.map((s) => [s.id, s.fullName]));
    const portalMap = new Map<string, PortalLinkInfo>();
    for (const p of portalLinks) {
      if (p.linkedCustomerId) {
        portalMap.set(p.linkedCustomerId, { userId: p.userId, email: p.email, avatarUrl: p.avatarUrl });
      }
    }

    const beatCountMap = new Map<string, number>();
    for (const acc of accountRows) {
      if (acc.assignedRouteBeatId) {
        beatCountMap.set(acc.assignedRouteBeatId, (beatCountMap.get(acc.assignedRouteBeatId) ?? 0) + 1);
      }
    }

    return {
      accounts: accountRows.map((c) => {
        const beat = c.assignedRouteBeatId ? beatMap.get(c.assignedRouteBeatId) : undefined;
        const portal = portalMap.get(c.id);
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
      }),
      beats: beatRows.map((b) => ({
        id: b.id,
        branchId: b.branchId,
        branchName: branchMap.get(b.branchId) ?? "Branch",
        beatCode: b.beatCode,
        beatName: b.beatName,
        cityOrZone: b.cityOrZone,
        territoryName: b.territoryName,
        scheduledDayOfWeek: b.scheduledDayOfWeek,
        assignedOrderTakerUserId: b.assignedOrderTakerUserId,
        assignedOrderTakerName: b.assignedOrderTakerUserId ? (staffMap.get(b.assignedOrderTakerUserId) ?? null) : null,
        assignedDriverUserId: b.assignedDriverUserId,
        assignedDriverName: b.assignedDriverUserId ? (staffMap.get(b.assignedDriverUserId) ?? null) : null,
        linkedAccountsCount: beatCountMap.get(b.id) ?? 0,
        isActive: b.isActive,
      })),
      pickers: {
        branches: branchRows,
        orderTakers: staffRows.filter((s) =>
          ["ORDER_TAKER_SFA", "VAN_SALESMAN", "OPERATIONS_MANAGER", "OWNER_CEO"].includes(s.roleType)
        ),
        drivers: staffRows.filter((s) =>
          ["DELIVERY_DRIVER", "VAN_SALESMAN", "OPERATIONS_MANAGER"].includes(s.roleType)
        ),
      },
    };
  });
}

export async function listConsumersDirectoryData(
  session: HydratedSessionPayload
): Promise<ConsumersDirectoryPayload> {
  assertManageB2cPermission(session);

  return withTenantRead(session.activeTenantId, async (rx) => {
    const [consumerRows, portalLinks] = await Promise.all([
      rx
        .select()
        .from(customers)
        .where(and(eq(customers.tenantId, session.activeTenantId), inArray(customers.buyerTier, [...B2C_TIER_LIST])))
        .orderBy(desc(customers.createdAt))
        .limit(300),
      rx
        .select({
          linkedCustomerId: tenantMemberships.linkedCustomerId,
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
            isNotNull(tenantMemberships.linkedCustomerId)
          )
        ),
    ]);

    const portalMap = new Map<string, PortalLinkInfo>();
    for (const p of portalLinks) {
      if (p.linkedCustomerId) {
        portalMap.set(p.linkedCustomerId, { userId: p.userId, email: p.email, avatarUrl: p.avatarUrl });
      }
    }

    return {
      consumers: consumerRows.map((c) => {
        const portal = portalMap.get(c.id);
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
      }),
      defaultBranchId: session.activeBranchId,
    };
  });
}
