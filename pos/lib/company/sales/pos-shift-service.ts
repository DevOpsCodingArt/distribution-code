import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { posShiftSessions } from "@/db/schema/06-customer-schemes-sales";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, toCents } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitDispatchAndShiftNotifications } from "@/lib/notifications/emit-dispatch-shift";
import { buildSalesPermissions, makeSalesCode, writeSalesAudit } from "./sales-route-helpers";
import { shiftCloseSchema, shiftOpenSchema, validateSalesSchema } from "./sales-schemas";
import { type SalesAuditMeta, SalesDomainError } from "./sales-types";

export async function openPosShift(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{ shiftId: string; shiftNumber: string }> {
  const perms = buildSalesPermissions(session);
  if (!perms.canDeskBill) throw new AuthError("FORBIDDEN", 403, "Requires pos.counter_bill permission to open a POS shift.");
  const parsed = validateSalesSchema(shiftOpenSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [alreadyOpen] = await tx
      .select({ id: posShiftSessions.id })
      .from(posShiftSessions)
      .where(and(eq(posShiftSessions.tenantId, session.activeTenantId), eq(posShiftSessions.cashierUserId, session.userId), eq(posShiftSessions.isClosed, false)))
      .limit(1);
    if (alreadyOpen) throw new SalesDomainError("SHIFT_ALREADY_OPEN", "You already have an active POS shift open.", 409);

    const shiftNumber = makeSalesCode("SH");
    const [created] = await tx
      .insert(posShiftSessions)
      .values({
        tenantId: session.activeTenantId,
        warehouseStoreId: v.warehouseStoreId,
        cashierUserId: session.userId,
        shiftNumber,
        openingFloatCash: v.openingFloatCash,
        systemExpectedCash: v.openingFloatCash,
      })
      .returning({ id: posShiftSessions.id });

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "OPEN_POS_SHIFT",
      entityTable: "pos_shift_sessions",
      entityId: created.id,
      newValues: { shiftNumber, openingFloatCash: v.openingFloatCash, warehouseStoreId: v.warehouseStoreId },
      meta,
    });
    return { shiftId: created.id, shiftNumber };
  });
}

export async function closePosShift(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{ shiftId: string; varianceRs: string }> {
  const perms = buildSalesPermissions(session);
  if (!perms.canDeskBill) throw new AuthError("FORBIDDEN", 403, "Requires pos.counter_bill permission to close a POS shift.");
  const parsed = validateSalesSchema(shiftCloseSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [shift] = await tx
      .select()
      .from(posShiftSessions)
      .where(and(eq(posShiftSessions.id, v.shiftId), eq(posShiftSessions.tenantId, session.activeTenantId)))
      .limit(1);
    if (!shift) throw new SalesDomainError("NOT_FOUND", "POS shift not found.", 404);
    if (shift.isClosed) throw new SalesDomainError("VALIDATION_ERROR", "Shift is already closed.", 400);
    if (shift.cashierUserId !== session.userId && !session.permissions.includes("rbac.manage_users")) {
      throw new AuthError("FORBIDDEN", 403, "Only the shift cashier or an admin can close this shift.");
    }

    const varianceCents = toCents(v.physicalCountedCash) - toCents(shift.systemExpectedCash);
    const varianceRs = fromCents(varianceCents);
    await tx
      .update(posShiftSessions)
      .set({
        physicalCountedCash: v.physicalCountedCash,
        cashVarianceShortOrExcess: varianceRs,
        isClosed: true,
        closedAt: new Date(),
      })
      .where(eq(posShiftSessions.id, shift.id));

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "CLOSE_POS_SHIFT",
      entityTable: "pos_shift_sessions",
      entityId: shift.id,
      oldValues: { systemExpectedCash: shift.systemExpectedCash },
      newValues: { physicalCountedCash: v.physicalCountedCash, varianceRs },
      meta,
    });
    return { shiftId: shift.id, shiftNumber: shift.shiftNumber, varianceRs, hasVariance: varianceCents !== BigInt(0) };
  });

  if (txOut.hasVariance) {
    scheduleNotificationsAfter(() =>
      emitDispatchAndShiftNotifications({
        kind: "POS_SHIFT_VARIANCE",
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actorName: session.fullName,
        shiftId: txOut.shiftId,
        shiftNumber: txOut.shiftNumber,
        varianceRs: txOut.varianceRs,
      })
    );
  }
  return { shiftId: txOut.shiftId, varianceRs: txOut.varianceRs };
}
