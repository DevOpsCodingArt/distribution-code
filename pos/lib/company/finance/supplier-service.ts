import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenantContext } from "@/db";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { validateFinanceSchema } from "./finance-schemas";
import { type AuditMetaInput, FinanceDomainError } from "./finance-types";
import { writeFinanceAudit } from "./finance-route-helpers";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEC2_RE = /^\d+(\.\d{1,2})?$/;
const optAny = () => z.unknown().optional();

const optStr = (maxLen: number, label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} exceeds ${maxLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const supplierSaveSchema = z.object({
  supplierId: optAny()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || UUID_RE.test(v), "Invalid Supplier ID."),
  supplierCode: optStr(50, "Supplier Code"),
  supplierName: optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length >= 2 && v.length <= 255, "Supplier Name must be 2-255 characters."),
  contactPerson: optStr(150, "Contact Person"),
  phone: optStr(30, "Phone"),
  email: optStr(255, "Email").refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid email address."),
  taxRegistrationNo: optStr(100, "NTN / Tax #"),
  dispatchAddress: optStr(400, "Address"),
  standardLeadTimeDays: z.coerce.number().int().min(0).max(365).default(3),
  creditDaysTerm: z.coerce.number().int().min(0).max(365).default(15),
  creditLimitGrantedBySupplier: optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? "0.00" : String(v).trim()))
    .refine((v) => DEC2_RE.test(v) && Number(v) >= 0, "Credit limit must be >= 0.")
    .transform((v) => Number(v).toFixed(2)),
  isActive: z.boolean().default(true),
});

const supplierToggleSchema = z.object({
  supplierId: optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => UUID_RE.test(v), "Valid Supplier ID is required."),
  isActive: z.boolean(),
});

function assertSupplierManage(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Portal accounts cannot manage suppliers.");
  }
  const ok =
    session.permissions.includes("rbac.manage_users") ||
    session.permissions.includes("finance.roznamcha") ||
    session.permissions.includes("khata.manage_ledgers") ||
    session.permissions.includes("inventory.blind_grn");
  if (!ok) {
    throw new AuthError("FORBIDDEN", 403, "Missing finance, khata, or procurement permission to manage suppliers.");
  }
}

export async function saveSupplier(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ supplierId: string; supplierCode: string }> {
  assertSupplierManage(session);
  const parsed = validateFinanceSchema(supplierSaveSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  try {
    return await withTenantContext(session.activeTenantId, async (tx) => {
      if (v.supplierId) {
        const [existing] = await tx
          .select()
          .from(suppliers)
          .where(and(eq(suppliers.id, v.supplierId), eq(suppliers.tenantId, session.activeTenantId)))
          .limit(1);
        if (!existing) throw new FinanceDomainError("NOT_FOUND", "Supplier not found.", 404);
        const nextCode = v.supplierCode ?? existing.supplierCode;
        await tx
          .update(suppliers)
          .set({
            supplierCode: nextCode,
            supplierName: v.supplierName,
            contactPerson: v.contactPerson,
            phone: v.phone,
            email: v.email,
            taxRegistrationNo: v.taxRegistrationNo,
            dispatchAddress: v.dispatchAddress,
            standardLeadTimeDays: v.standardLeadTimeDays,
            creditDaysTerm: v.creditDaysTerm,
            creditLimitGrantedBySupplier: v.creditLimitGrantedBySupplier,
            isActive: v.isActive,
          })
          .where(eq(suppliers.id, existing.id));
        await writeFinanceAudit(tx, {
          tenantId: session.activeTenantId,
          actorUserId: session.userId,
          actionType: "UPDATE_SUPPLIER",
          entityTable: "suppliers",
          entityId: existing.id,
          oldValues: { supplierName: existing.supplierName, isActive: existing.isActive },
          newValues: { supplierCode: nextCode, supplierName: v.supplierName, isActive: v.isActive },
          meta,
        });
        return { supplierId: existing.id, supplierCode: nextCode };
      }

      const code = v.supplierCode ?? `SUP-${randomBytes(3).toString("hex").toUpperCase()}`;
      const [created] = await tx
        .insert(suppliers)
        .values({
          tenantId: session.activeTenantId,
          supplierCode: code,
          supplierName: v.supplierName,
          contactPerson: v.contactPerson,
          phone: v.phone,
          email: v.email,
          taxRegistrationNo: v.taxRegistrationNo,
          dispatchAddress: v.dispatchAddress,
          standardLeadTimeDays: v.standardLeadTimeDays,
          creditDaysTerm: v.creditDaysTerm,
          creditLimitGrantedBySupplier: v.creditLimitGrantedBySupplier,
          isActive: v.isActive,
        })
        .returning({ id: suppliers.id });

      await writeFinanceAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_SUPPLIER",
        entityTable: "suppliers",
        entityId: created.id,
        newValues: { supplierCode: code, supplierName: v.supplierName },
        meta,
      });
      return { supplierId: created.id, supplierCode: code };
    });
  } catch (err) {
    if (err instanceof FinanceDomainError || err instanceof AuthError) throw err;
    if (err && typeof err === "object" && (err as { code?: string }).code === "23505") {
      throw new FinanceDomainError("DUPLICATE_RECORD", "A supplier with that Supplier Code already exists.", 409);
    }
    throw err;
  }
}

export async function toggleSupplierActive(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ supplierId: string; isActive: boolean }> {
  assertSupplierManage(session);
  const parsed = validateFinanceSchema(supplierToggleSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select({ id: suppliers.id, isActive: suppliers.isActive, supplierName: suppliers.supplierName })
      .from(suppliers)
      .where(and(eq(suppliers.id, v.supplierId), eq(suppliers.tenantId, session.activeTenantId)))
      .limit(1);
    if (!existing) throw new FinanceDomainError("NOT_FOUND", "Supplier not found.", 404);
    await tx.update(suppliers).set({ isActive: v.isActive }).where(eq(suppliers.id, existing.id));
    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "TOGGLE_SUPPLIER_ACTIVE",
      entityTable: "suppliers",
      entityId: existing.id,
      oldValues: { isActive: existing.isActive },
      newValues: { isActive: v.isActive },
      meta,
    });
    return { supplierId: existing.id, isActive: v.isActive };
  });
}
