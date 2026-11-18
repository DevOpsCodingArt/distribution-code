import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import type {
  B2bBuyerTier,
  B2cBuyerTier,
  ConsumersDirectoryPayload,
  TradeDirectoryPayload,
} from "./types";
import { assertManageB2bPermission, assertManageB2cPermission } from "./validators";

const B2B_TIER_LIST = [
  "BUSINESS_RETAILER",
  "WHOLESALER",
  "SUB_DISTRIBUTOR",
  "INSTITUTIONAL",
] as const;

const B2C_TIER_LIST = ["END_USER_MRP", "VIP_MEMBER"] as const;

export async function listTradeDirectoryData(
  session: HydratedSessionPayload
): Promise<TradeDirectoryPayload> {
  assertManageB2bPermission(session);

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [accountRows, beatRows, branchRows, staffRows, portalLinks] = await Promise.all([
      tx
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.tenantId, session.activeTenantId),
            inArray(customers.buyerTier, [...B2B_TIER_LIST])
          )
        )
        .orderBy(desc(customers.createdAt))
        .limit(300),
      tx
        .select()
        .from(routeBeats)
        .where(eq(routeBeats.tenantId, session.activeTenantId))
        .orderBy(asc(routeBeats.beatCode)),
      tx
        .select({
          id: tenantBranches.id,
          branchCode: tenantBranches.branchCode,
          branchName: tenantBranches.branchName,
        })
        .from(tenantBranches)
        .where(and(eq(tenantBranches.tenantId, session.activeTenantId), eq(tenantBranches.isActive, true)))
        .orderBy(asc(tenantBranches.branchCode)),
      tx
        .select({
          id: globalUsers.id,
          fullName: globalUsers.fullName,
          employeeCode: tenantMemberships.employeeCode,
          roleType: tenantMemberships.roleType,
        })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.isActive, true))),
      tx
        .select({ linkedCustomerId: tenantMemberships.linkedCustomerId })
        .from(tenantMemberships)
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
    const portalLinkedIds = new Set(
      portalLinks.map((p) => p.linkedCustomerId).filter((id): id is string => Boolean(id))
    );

    const beatCountMap = new Map<string, number>();
    for (const acc of accountRows) {
      if (acc.assignedRouteBeatId) {
        beatCountMap.set(acc.assignedRouteBeatId, (beatCountMap.get(acc.assignedRouteBeatId) ?? 0) + 1);
      }
    }

    return {
      accounts: accountRows.map((c) => {
        const beat = c.assignedRouteBeatId ? beatMap.get(c.assignedRouteBeatId) : undefined;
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
          isVerifiedActive: c.isVerifiedActive,
          hasPortalLogin: portalLinkedIds.has(c.id),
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
        assignedOrderTakerName: b.assignedOrderTakerUserId
          ? (staffMap.get(b.assignedOrderTakerUserId) ?? null)
          : null,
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

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [consumerRows, portalLinks] = await Promise.all([
      tx
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.tenantId, session.activeTenantId),
            inArray(customers.buyerTier, [...B2C_TIER_LIST])
          )
        )
        .orderBy(desc(customers.createdAt))
        .limit(300),
      tx
        .select({ linkedCustomerId: tenantMemberships.linkedCustomerId })
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.tenantId, session.activeTenantId),
            eq(tenantMemberships.isActive, true),
            isNotNull(tenantMemberships.linkedCustomerId)
          )
        ),
    ]);

    const portalLinkedIds = new Set(
      portalLinks.map((p) => p.linkedCustomerId).filter((id): id is string => Boolean(id))
    );

    return {
      consumers: consumerRows.map((c) => ({
        id: c.id,
        customerCode: c.customerCode,
        fullName: c.shopOrBuyerName,
        phone: c.phone,
        whatsappPhone: c.whatsappPhone,
        buyerTier: c.buyerTier as B2cBuyerTier,
        address: c.address,
        loyaltyPointsBalance: c.loyaltyPointsBalance,
        isVerifiedActive: c.isVerifiedActive,
        hasPortalLogin: portalLinkedIds.has(c.id),
        createdAt: c.createdAt.toISOString(),
      })),
      defaultBranchId: session.activeBranchId,
    };
  });
}
