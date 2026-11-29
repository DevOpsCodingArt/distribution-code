import { and, eq } from "drizzle-orm";
import { db, withTenantContext } from "@/db";
import {
  globalUsers,
  tenantBrandConfigs,
  tenantMemberships,
  tenants,
} from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { evictSessionCache } from "@/lib/auth/session";
import {
  loadPortalCustomerSummaryInTx,
  type PortalSessionContext,
} from "./portal-guard";
import {
  PortalDomainError,
  type PortalAccountPayload,
  type PortalAuditMeta,
} from "./portal-types";

export async function getPortalAccount(
  ctx: PortalSessionContext
): Promise<PortalAccountPayload> {
  const tenantId = ctx.session.activeTenantId;
  return withTenantContext(tenantId, async (tx) => {
    const [customer, [custRow], [brandRow]] = await Promise.all([
      loadPortalCustomerSummaryInTx(tx, ctx),
      tx
        .select({ assignedRouteBeatId: customers.assignedRouteBeatId })
        .from(customers)
        .where(and(eq(customers.id, ctx.customerId), eq(customers.tenantId, tenantId)))
        .limit(1),
      tx
        .select({
          displayBrandName: tenantBrandConfigs.displayBrandName,
          qrStoreInviteCode: tenantBrandConfigs.qrStoreInviteCode,
        })
        .from(tenantBrandConfigs)
        .where(eq(tenantBrandConfigs.tenantId, tenantId))
        .limit(1),
    ]);

    let assignedOrderTaker: PortalAccountPayload["assignedOrderTaker"] = null;
    if (ctx.isB2b && custRow?.assignedRouteBeatId) {
      const [beatRow] = await tx
        .select({
          beatName: routeBeats.beatName,
          scheduledDay: routeBeats.scheduledDayOfWeek,
          otName: globalUsers.fullName,
          otPhone: globalUsers.phone,
        })
        .from(routeBeats)
        .innerJoin(globalUsers, eq(routeBeats.assignedOrderTakerUserId, globalUsers.id))
        .where(
          and(
            eq(routeBeats.id, custRow.assignedRouteBeatId),
            eq(routeBeats.tenantId, tenantId)
          )
        )
        .limit(1);

      if (beatRow) {
        assignedOrderTaker = {
          fullName: beatRow.otName,
          phone: beatRow.otPhone,
          beatName: beatRow.beatName,
          scheduledDay: beatRow.scheduledDay,
        };
      }
    }

    return {
      customer,
      email: ctx.session.email,
      assignedOrderTaker,
      activeStore: {
        tenantId,
        tenantSlug: ctx.session.activeTenantSlug,
        tradeName: ctx.session.activeTenantTradeName,
        displayBrandName: brandRow?.displayBrandName ?? ctx.session.brandConfig.displayBrandName,
        qrStoreInviteCode: brandRow?.qrStoreInviteCode ?? "",
      },
      connectedStores: ctx.session.availableTenants.map((t) => ({
        tenantId: t.tenantId,
        tenantSlug: t.tenantSlug,
        tradeName: t.tradeName,
        roleType: t.roleType,
        isActive: t.tenantId === tenantId,
      })),
    };
  });
}

export async function updatePortalAccount(
  ctx: PortalSessionContext,
  body: Record<string, unknown>,
  meta: PortalAuditMeta
): Promise<PortalAccountPayload> {
  const address = typeof body.address === "string" ? body.address.trim().slice(0, 400) : "";
  const whatsappPhone =
    typeof body.whatsappPhone === "string" ? body.whatsappPhone.trim().slice(0, 30) : "";
  const ownerContactName =
    typeof body.ownerContactName === "string" ? body.ownerContactName.trim().slice(0, 150) : "";

  const tenantId = ctx.session.activeTenantId;
  await withTenantContext(tenantId, async (tx) => {
    await tx
      .update(customers)
      .set({
        address: address || null,
        whatsappPhone: whatsappPhone || null,
        ownerContactName: ownerContactName || null,
      })
      .where(and(eq(customers.id, ctx.customerId), eq(customers.tenantId, tenantId)));

    await tx.insert(immutableAuditLogs).values({
      tenantId,
      actorUserId: ctx.session.userId,
      moduleName: "portal",
      actionType: "PORTAL_PROFILE_UPDATED",
      entityTable: "customers",
      entityId: ctx.customerId,
      newValues: { address: address || null, whatsappPhone: whatsappPhone || null, ownerContactName: ownerContactName || null },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  });

  return getPortalAccount(ctx);
}

export async function connectPortalStoreByInviteCode(
  ctx: PortalSessionContext,
  rawInviteCode: string,
  meta: PortalAuditMeta
): Promise<{ tenantId: string; tradeName: string; alreadyConnected: boolean }> {
  const code = rawInviteCode.trim().toUpperCase();
  if (code.length < 4 || code.length > 64) {
    throw new PortalDomainError("VALIDATION_ERROR", "Enter a valid store QR / invite code.", 400);
  }

  const [target] = await db
    .select({
      tenantId: tenants.id,
      tradeName: tenants.tradeName,
      status: tenants.status,
      enableB2b: tenantBrandConfigs.enableB2bRetailerPortal,
      enableB2c: tenantBrandConfigs.enableB2cEndUserPortal,
    })
    .from(tenantBrandConfigs)
    .innerJoin(tenants, eq(tenantBrandConfigs.tenantId, tenants.id))
    .where(eq(tenantBrandConfigs.qrStoreInviteCode, code))
    .limit(1);

  if (!target || target.status !== "ACTIVE") {
    throw new PortalDomainError("NOT_FOUND", "No active distributor store matches that invite code.", 404);
  }
  if (ctx.isB2b && !target.enableB2b) {
    throw new PortalDomainError("CHANNEL_DISABLED", "That distributor has not enabled the B2B Portal.", 403);
  }
  if (!ctx.isB2b && !target.enableB2c) {
    throw new PortalDomainError("CHANNEL_DISABLED", "That distributor has not enabled the B2C Storefront.", 403);
  }

  let alreadyConnected = false;
  await withTenantContext(target.tenantId, async (tx) => {
    const [existingMem] = await tx
      .select({ id: tenantMemberships.id })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, target.tenantId),
          eq(tenantMemberships.globalUserId, ctx.session.userId)
        )
      )
      .limit(1);

    if (existingMem) {
      alreadyConnected = true;
      return;
    }

    const custCode = `PRT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const [createdCust] = await tx
      .insert(customers)
      .values({
        tenantId: target.tenantId,
        customerCode: custCode,
        shopOrBuyerName: ctx.session.fullName,
        phone: ctx.session.phone ?? "+923000000000",
        buyerTier: ctx.isB2b ? "BUSINESS_RETAILER" : "END_USER_MRP",
        channelType: ctx.isB2b ? "GENERAL_TRADE_KIRANA" : "WALK_IN_END_USER",
        allowCreditBilling: false,
        creditLimitAmount: "0.00",
      })
      .returning({ id: customers.id });

    await tx.insert(tenantMemberships).values({
      tenantId: target.tenantId,
      globalUserId: ctx.session.userId,
      roleType: ctx.isB2b ? "B2B_RETAILER_BUYER" : "B2C_END_USER_BUYER",
      linkedCustomerId: createdCust.id,
      isActive: true,
    });

    await tx.insert(immutableAuditLogs).values({
      tenantId: target.tenantId,
      actorUserId: ctx.session.userId,
      moduleName: "portal",
      actionType: "PORTAL_STORE_CONNECTED",
      entityTable: "customers",
      entityId: createdCust.id,
      newValues: { inviteCode: code, roleType: ctx.isB2b ? "B2B_RETAILER_BUYER" : "B2C_END_USER_BUYER" },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  });

  evictSessionCache(ctx.session.userId);
  return { tenantId: target.tenantId, tradeName: target.tradeName, alreadyConnected };
}
