import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  makeDirectoryCode,
  mapDirectoryPgError,
  provisionCustomerPortalLoginInTx,
  writeDirectoryAuditLog,
} from "./directory-portal-helper";
import { listConsumersDirectoryData, listTradeDirectoryData } from "./directory-queries";
import {
  DirectoryDomainError,
  type AuditMetaInput,
  type DirectConsumerDto,
  type RouteBeatDto,
} from "./types";
import {
  assertManageB2bPermission,
  assertManageB2cPermission,
  isValidUuid,
  normalizePhone,
  optionalText,
  parseB2cTier,
  parseBoundedInt,
  requireText,
} from "./validators";

async function findBeatOrThrow(
  session: HydratedSessionPayload,
  beatId: string
): Promise<RouteBeatDto> {
  const payload = await listTradeDirectoryData(session);
  const found = payload.beats.find((b) => b.id === beatId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Route beat not found.", 404);
  return found;
}

async function findConsumerOrThrow(
  session: HydratedSessionPayload,
  consumerId: string
): Promise<DirectConsumerDto> {
  const payload = await listConsumersDirectoryData(session);
  const found = payload.consumers.find((c) => c.id === consumerId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Consumer not found.", 404);
  return found;
}

export async function createRouteBeat(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<RouteBeatDto> {
  assertManageB2bPermission(session);
  const branchId = isValidUuid(body.branchId) ? body.branchId.trim() : session.activeBranchId;
  if (!branchId) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Branch selection is required for route beat.", 400);
  }
  const beatCode = optionalText(body.beatCode, 50)?.toUpperCase() ?? makeDirectoryCode("BT");
  const beatName = requireText(body.beatName, "Beat Name", 150);
  const cityOrZone = requireText(body.cityOrZone, "City / Zone", 100);
  const territoryName = optionalText(body.territoryName, 100);
  const scheduledDayOfWeek = optionalText(body.scheduledDayOfWeek, 30);
  const assignedOrderTakerUserId = isValidUuid(body.assignedOrderTakerUserId)
    ? body.assignedOrderTakerUserId.trim()
    : null;
  const assignedDriverUserId = isValidUuid(body.assignedDriverUserId)
    ? body.assignedDriverUserId.trim()
    : null;

  const beatId = await withTenantContext(session.activeTenantId, async (tx) => {
    try {
      const [inserted] = await tx
        .insert(routeBeats)
        .values({
          tenantId: session.activeTenantId,
          branchId,
          beatCode,
          beatName,
          cityOrZone,
          territoryName,
          scheduledDayOfWeek,
          assignedOrderTakerUserId,
          assignedDriverUserId,
          isActive: body.isActive !== false,
        })
        .returning({ id: routeBeats.id });

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_ROUTE_BEAT",
        entityTable: "route_beats",
        entityId: inserted.id,
        newValues: { beatCode, beatName, cityOrZone },
        meta,
      });

      return inserted.id;
    } catch (err) {
      mapDirectoryPgError(err, `Route beat code "${beatCode}" already exists.`);
    }
  });

  return findBeatOrThrow(session, beatId);
}

export async function updateRouteBeat(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<RouteBeatDto> {
  assertManageB2bPermission(session);
  if (!isValidUuid(body.id)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Valid route beat id is required.", 400);
  }
  const beatId = body.id.trim();

  await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(routeBeats)
      .where(and(eq(routeBeats.id, beatId), eq(routeBeats.tenantId, session.activeTenantId)))
      .limit(1);

    if (!existing) throw new DirectoryDomainError("NOT_FOUND", "Route beat not found.", 404);

    await tx
      .update(routeBeats)
      .set({
        beatName: body.beatName !== undefined ? requireText(body.beatName, "Beat Name", 150) : existing.beatName,
        cityOrZone:
          body.cityOrZone !== undefined ? requireText(body.cityOrZone, "City / Zone", 100) : existing.cityOrZone,
        territoryName:
          body.territoryName !== undefined ? optionalText(body.territoryName, 100) : existing.territoryName,
        scheduledDayOfWeek:
          body.scheduledDayOfWeek !== undefined
            ? optionalText(body.scheduledDayOfWeek, 30)
            : existing.scheduledDayOfWeek,
        assignedOrderTakerUserId:
          body.assignedOrderTakerUserId !== undefined
            ? isValidUuid(body.assignedOrderTakerUserId)
              ? body.assignedOrderTakerUserId.trim()
              : null
            : existing.assignedOrderTakerUserId,
        assignedDriverUserId:
          body.assignedDriverUserId !== undefined
            ? isValidUuid(body.assignedDriverUserId)
              ? body.assignedDriverUserId.trim()
              : null
            : existing.assignedDriverUserId,
        isActive: body.isActive !== undefined ? body.isActive === true : existing.isActive,
      })
      .where(eq(routeBeats.id, existing.id));

    await writeDirectoryAuditLog(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "UPDATE_ROUTE_BEAT",
      entityTable: "route_beats",
      entityId: existing.id,
      oldValues: { beatName: existing.beatName, isActive: existing.isActive },
      newValues: { beatName: body.beatName ?? existing.beatName, isActive: body.isActive ?? existing.isActive },
      meta,
    });
  });

  const payload = await listTradeDirectoryData(session);
  const found = payload.beats.find((b) => b.id === beatId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Updated route beat not found.", 404);
  return found;
}

export async function createDirectConsumer(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<DirectConsumerDto> {
  assertManageB2cPermission(session);
  const fullName = requireText(body.fullName, "Consumer Name", 255);
  const customerCode =
    optionalText(body.customerCode, 60)?.toUpperCase() ?? makeDirectoryCode("CON");
  const phone = normalizePhone(body.phone, "Mobile Phone");
  const whatsappPhone = body.whatsappPhone ? normalizePhone(body.whatsappPhone, "WhatsApp Phone") : null;
  const buyerTier = parseB2cTier(body.buyerTier, "END_USER_MRP");
  const address = optionalText(body.address, 500);
  const loyaltyPointsBalance = parseBoundedInt(body.loyaltyPointsBalance, "Loyalty Points", 0, 1000000, 0);
  const isVerifiedActive = body.isVerifiedActive !== false;
  const createPortalLogin = body.createPortalLogin === true;
  const portalPassword = typeof body.portalPassword === "string" ? body.portalPassword : "";

  const createdId = await withTenantContext(session.activeTenantId, async (tx) => {
    try {
      const [inserted] = await tx
        .insert(customers)
        .values({
          tenantId: session.activeTenantId,
          customerCode,
          shopOrBuyerName: fullName,
          ownerContactName: fullName,
          phone,
          whatsappPhone,
          buyerTier,
          channelType: "WALK_IN_END_USER",
          address,
          allowCreditBilling: false,
          allowChequePayment: false,
          creditLimitAmount: "0.00",
          loyaltyPointsBalance,
          isVerifiedActive,
        })
        .returning({ id: customers.id });

      if (createPortalLogin) {
        await provisionCustomerPortalLoginInTx(tx, {
          tenantId: session.activeTenantId,
          branchId: session.activeBranchId,
          customerId: inserted.id,
          fullName,
          phone,
          rawPassword: portalPassword,
          roleType: "B2C_END_USER_BUYER",
        });
      }

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_DIRECT_CONSUMER",
        entityTable: "customers",
        entityId: inserted.id,
        newValues: { customerCode, fullName, buyerTier, phone, createPortalLogin },
        meta,
      });

      return inserted.id;
    } catch (err) {
      mapDirectoryPgError(err, `Consumer code "${customerCode}" already exists.`);
    }
  });

  return findConsumerOrThrow(session, createdId);
}

export async function updateDirectConsumer(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<DirectConsumerDto> {
  assertManageB2cPermission(session);
  if (!isValidUuid(body.id)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Valid consumer id is required.", 400);
  }
  const consumerId = body.id.trim();

  await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(customers)
      .where(and(eq(customers.id, consumerId), eq(customers.tenantId, session.activeTenantId)))
      .limit(1);

    if (!existing) throw new DirectoryDomainError("NOT_FOUND", "Consumer not found.", 404);

    const nextName =
      body.fullName !== undefined ? requireText(body.fullName, "Consumer Name", 255) : existing.shopOrBuyerName;
    const nextPhone = body.phone !== undefined ? normalizePhone(body.phone, "Mobile Phone") : existing.phone;
    const nextTier =
      body.buyerTier !== undefined ? parseB2cTier(body.buyerTier) : parseB2cTier(existing.buyerTier);

    await tx
      .update(customers)
      .set({
        shopOrBuyerName: nextName,
        ownerContactName: nextName,
        phone: nextPhone,
        whatsappPhone:
          body.whatsappPhone !== undefined
            ? body.whatsappPhone
              ? normalizePhone(body.whatsappPhone, "WhatsApp Phone")
              : null
            : existing.whatsappPhone,
        buyerTier: nextTier,
        address: body.address !== undefined ? optionalText(body.address, 500) : existing.address,
        loyaltyPointsBalance:
          body.loyaltyPointsBalance !== undefined
            ? parseBoundedInt(body.loyaltyPointsBalance, "Loyalty Points", 0, 1000000, 0)
            : existing.loyaltyPointsBalance,
        isVerifiedActive:
          body.isVerifiedActive !== undefined ? body.isVerifiedActive === true : existing.isVerifiedActive,
      })
      .where(eq(customers.id, existing.id));

    if (body.createPortalLogin === true) {
      await provisionCustomerPortalLoginInTx(tx, {
        tenantId: session.activeTenantId,
        branchId: session.activeBranchId,
        customerId: existing.id,
        fullName: nextName,
        phone: nextPhone,
        rawPassword: typeof body.portalPassword === "string" ? body.portalPassword : "",
        roleType: "B2C_END_USER_BUYER",
      });
    }

    await writeDirectoryAuditLog(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "UPDATE_DIRECT_CONSUMER",
      entityTable: "customers",
      entityId: existing.id,
      oldValues: { fullName: existing.shopOrBuyerName, buyerTier: existing.buyerTier, isVerifiedActive: existing.isVerifiedActive },
      newValues: { fullName: nextName, buyerTier: nextTier, isVerifiedActive: body.isVerifiedActive ?? existing.isVerifiedActive },
      meta,
    });
  });

  const payload = await listConsumersDirectoryData(session);
  const found = payload.consumers.find((c) => c.id === consumerId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Updated consumer not found.", 404);
  return found;
}
