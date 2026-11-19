import { and, desc, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { customerSpecialRates, priceTierRules, products } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches } from "@/db/schema/04-warehouse-fefo-depot";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { computePercentCents, fromCents, roundDivHalfUp, toCents } from "@/lib/core-engine/money";
import { writeInventoryAuditLog } from "./inventory-media-helper";
import { priceTierFormSchema, validateInventorySchema } from "./inventory-zod";
import { type AuditMetaInput, type BuyerTier, InventoryDomainError, type UomLevel } from "./types";

type DbTx = Parameters<Parameters<typeof withTenantContext>[1]>[0];

const BI_ZERO = BigInt(0);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertFloorPriceManage(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Buyers cannot edit pricing rules.");
  }
  const ok = session.permissions.includes("pricing.view_floor") || session.permissions.includes("rbac.manage_users");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Requires pricing.view_floor permission to edit price tiers.");
}

export async function upsertPriceTierRule(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertFloorPriceManage(session);
  const parsed = validateInventorySchema(priceTierFormSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(priceTierRules)
      .where(
        and(
          eq(priceTierRules.tenantId, session.activeTenantId),
          eq(priceTierRules.productId, v.productId),
          eq(priceTierRules.buyerTier, v.buyerTier),
          eq(priceTierRules.uomName, v.uomName),
          eq(priceTierRules.minSlabBaseQty, v.minSlabBaseQty)
        )
      )
      .limit(1);

    const ruleId = existing
      ? (
          await tx
            .update(priceTierRules)
            .set({
              standardTierUnitPrice: v.standardTierUnitPrice,
              minSellingFloorPrice: v.minSellingFloorPrice,
              cashPaymentDiscountPct: v.cashPaymentDiscountPct,
              effectiveFrom: v.effectiveFrom,
              effectiveTo: v.effectiveTo,
              isActive: v.isActive,
            })
            .where(eq(priceTierRules.id, existing.id))
            .returning({ id: priceTierRules.id })
        )[0].id
      : (
          await tx
            .insert(priceTierRules)
            .values({
              tenantId: session.activeTenantId,
              productId: v.productId,
              buyerTier: v.buyerTier,
              uomName: v.uomName,
              minSlabBaseQty: v.minSlabBaseQty,
              standardTierUnitPrice: v.standardTierUnitPrice,
              minSellingFloorPrice: v.minSellingFloorPrice,
              cashPaymentDiscountPct: v.cashPaymentDiscountPct,
              effectiveFrom: v.effectiveFrom,
              effectiveTo: v.effectiveTo,
              isActive: v.isActive,
            })
            .returning({ id: priceTierRules.id })
        )[0].id;

    await writeInventoryAuditLog(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "UPSERT_PRICE_TIER_RULE",
      entityTable: "price_tier_rules",
      entityId: ruleId,
      newValues: { productId: v.productId, buyerTier: v.buyerTier, uomName: v.uomName, standardTierUnitPrice: v.standardTierUnitPrice, isActive: v.isActive },
      meta,
    });
    return { id: ruleId };
  });
}

export async function upsertCustomerSpecialRate(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertFloorPriceManage(session);
  const customerId = typeof body.customerId === "string" ? body.customerId.trim() : "";
  const productId = typeof body.productId === "string" ? body.productId.trim() : "";
  if (!UUID_RE.test(customerId) || !UUID_RE.test(productId)) {
    throw new InventoryDomainError("VALIDATION_ERROR", "Valid customerId and productId required.", 400);
  }
  const netCents = toCents(String(body.agreedNetUnitPrice ?? "0"));
  if (netCents <= BI_ZERO) throw new InventoryDomainError("VALIDATION_ERROR", "Agreed Net Unit Price must exceed 0.", 400);
  const floorRaw = body.minFloorPriceOverride ? fromCents(toCents(String(body.minFloorPriceOverride))) : null;
  if (floorRaw && toCents(floorRaw) > netCents) {
    throw new InventoryDomainError("VALIDATION_ERROR", "Floor override cannot exceed Agreed Net Price.", 400);
  }
  const discPct = fromCents(toCents(String(body.fixedTradeDiscountPct ?? "0")));
  const today = new Date().toISOString().slice(0, 10);

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx.select().from(customerSpecialRates).where(and(eq(customerSpecialRates.tenantId, session.activeTenantId), eq(customerSpecialRates.customerId, customerId), eq(customerSpecialRates.productId, productId))).limit(1);
    const id = existing
      ? (await tx.update(customerSpecialRates).set({ agreedNetUnitPrice: fromCents(netCents), minFloorPriceOverride: floorRaw, fixedTradeDiscountPct: discPct, isActive: body.isActive === true }).where(eq(customerSpecialRates.id, existing.id)).returning({ id: customerSpecialRates.id }))[0].id
      : (await tx.insert(customerSpecialRates).values({ tenantId: session.activeTenantId, customerId, productId, agreedNetUnitPrice: fromCents(netCents), minFloorPriceOverride: floorRaw, fixedTradeDiscountPct: discPct, effectiveFrom: today, isActive: body.isActive === true }).returning({ id: customerSpecialRates.id }))[0].id;

    await writeInventoryAuditLog(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "UPSERT_SPECIAL_RATE", entityTable: "customer_special_rates", entityId: id, newValues: { customerId, productId, agreedNetUnitPrice: fromCents(netCents) }, meta });
    return { id };
  });
}

export async function runBulkMarginPriceRevision(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{
  previewRows: Array<{
    ruleId: string;
    skuCode: string;
    productName: string;
    buyerTier: string;
    estimatedNewCostRs: string;
    currentStandardRs: string;
    currentFloorRs: string;
    suggestedStandardRs: string;
    suggestedFloorRs: string;
    isBelowCost: boolean;
    isMarginBreach: boolean;
  }>;
  updatedCount: number;
}> {
  assertFloorPriceManage(session);
  if (!session.permissions.includes("pricing.view_cost")) {
    throw new AuthError("FORBIDDEN", 403, "Requires pricing.view_cost permission for bulk margin revision.");
  }
  const action = body.action === "APPLY" ? "APPLY" : "PREVIEW";
  const costHikePct = Number(body.costHikePct ?? 0);
  const targetMarginPct = Number(body.targetMinMarginPct ?? 10);
  const categoryFilter = typeof body.categoryName === "string" ? body.categoryName.trim() : "";

  if (!Number.isFinite(costHikePct) || costHikePct < -50 || costHikePct > 500 || targetMarginPct < 0 || targetMarginPct >= 90) {
    throw new InventoryDomainError("VALIDATION_ERROR", "Invalid cost hike % or target margin %.", 400);
  }

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [prods, rules, batches] = await Promise.all([
      tx.select().from(products).where(eq(products.tenantId, session.activeTenantId)),
      tx.select().from(priceTierRules).where(and(eq(priceTierRules.tenantId, session.activeTenantId), eq(priceTierRules.isActive, true))),
      tx.select().from(inventoryBatches).where(eq(inventoryBatches.tenantId, session.activeTenantId)).orderBy(desc(inventoryBatches.createdAt)),
    ]);

    const prodMap = new Map(prods.map((p) => [p.id, p]));
    const costByProd = new Map<string, bigint>();
    for (const b of batches) {
      if (!costByProd.has(b.productId)) costByProd.set(b.productId, toCents(b.landedUnitCost));
    }

    const previewRows: Array<{
      ruleId: string;
      skuCode: string;
      productName: string;
      buyerTier: string;
      estimatedNewCostRs: string;
      currentStandardRs: string;
      currentFloorRs: string;
      suggestedStandardRs: string;
      suggestedFloorRs: string;
      isBelowCost: boolean;
      isMarginBreach: boolean;
    }> = [];

    const pendingRuleUpdates: Array<{ id: string; floor: string; std: string }> = [];
    const marginMultiplierBps = BigInt(Math.round((100 + targetMarginPct) * 100));

    for (const r of rules) {
      const prod = prodMap.get(r.productId);
      if (!prod) continue;
      if (categoryFilter && prod.categoryName !== categoryFilter) continue;

      const baseCost = costByProd.get(prod.id) ?? BI_ZERO;
      const newCost = baseCost + computePercentCents(baseCost, costHikePct);
      const curStd = toCents(r.standardTierUnitPrice);
      const curFloor = toCents(r.minSellingFloorPrice);
      const minRequiredForMargin = roundDivHalfUp(newCost * marginMultiplierBps, BigInt(10000));
      const isBelowCost = curFloor < newCost || curStd < newCost;
      const isMarginBreach = newCost > BI_ZERO && (curFloor < minRequiredForMargin || curStd < minRequiredForMargin);
      const suggestedFloor = curFloor > minRequiredForMargin ? curFloor : minRequiredForMargin;
      const suggestedStd = curStd > suggestedFloor ? curStd : suggestedFloor;

      if (action === "APPLY" && (isBelowCost || isMarginBreach) && newCost > BI_ZERO) {
        pendingRuleUpdates.push({
          id: r.id,
          floor: fromCents(suggestedFloor),
          std: fromCents(suggestedStd),
        });
      }

      previewRows.push({
        ruleId: r.id,
        skuCode: prod.skuCode,
        productName: prod.productName,
        buyerTier: r.buyerTier,
        estimatedNewCostRs: fromCents(newCost),
        currentStandardRs: r.standardTierUnitPrice,
        currentFloorRs: r.minSellingFloorPrice,
        suggestedStandardRs: fromCents(suggestedStd),
        suggestedFloorRs: fromCents(suggestedFloor),
        isBelowCost,
        isMarginBreach,
      });
    }

    if (pendingRuleUpdates.length > 0) {
      await Promise.all(
        pendingRuleUpdates.map((u) =>
          tx
            .update(priceTierRules)
            .set({ minSellingFloorPrice: u.floor, standardTierUnitPrice: u.std })
            .where(eq(priceTierRules.id, u.id))
        )
      );
    }

    const updatedCount = pendingRuleUpdates.length;

    if (action === "APPLY" && updatedCount > 0) {
      await writeInventoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "BULK_MARGIN_PRICE_REVISION",
        entityTable: "price_tier_rules",
        entityId: session.activeTenantId,
        newValues: { costHikePct, targetMarginPct, updatedCount },
        meta,
      });
    }

    return { previewRows: previewRows.slice(0, 150), updatedCount };
  });
}

async function syncQuickPriceRuleInTx(
  tx: DbTx,
  tenantId: string,
  productId: string,
  buyerTier: BuyerTier,
  uomName: UomLevel,
  unitPrice: string
): Promise<void> {
  const [existing] = await tx
    .select()
    .from(priceTierRules)
    .where(
      and(
        eq(priceTierRules.tenantId, tenantId),
        eq(priceTierRules.productId, productId),
        eq(priceTierRules.buyerTier, buyerTier),
        eq(priceTierRules.uomName, uomName),
        eq(priceTierRules.minSlabBaseQty, "1.0000")
      )
    )
    .limit(1);
  if (existing) {
    const nextFloor = Number(existing.minSellingFloorPrice) > Number(unitPrice) ? unitPrice : existing.minSellingFloorPrice;
    await tx.update(priceTierRules).set({ standardTierUnitPrice: unitPrice, minSellingFloorPrice: nextFloor, isActive: true }).where(eq(priceTierRules.id, existing.id));
    return;
  }
  await tx.insert(priceTierRules).values({
    tenantId,
    productId,
    buyerTier,
    uomName,
    minSlabBaseQty: "1.0000",
    standardTierUnitPrice: unitPrice,
    minSellingFloorPrice: unitPrice,
    cashPaymentDiscountPct: "0.00",
    effectiveFrom: new Date().toISOString().slice(0, 10),
    isActive: true,
  });
}

export async function syncQuickPricesInTx(
  tx: DbTx,
  session: HydratedSessionPayload,
  productId: string,
  baseUom: UomLevel,
  mrp: string | null,
  wholesale: string | null
): Promise<void> {
  if (mrp !== null && Number(mrp) > 0) {
    await syncQuickPriceRuleInTx(tx, session.activeTenantId, productId, "END_USER_MRP", baseUom, mrp);
  }
  if (wholesale !== null && Number(wholesale) > 0 && session.permissions.includes("pricing.view_wholesale")) {
    await syncQuickPriceRuleInTx(tx, session.activeTenantId, productId, "WHOLESALER", baseUom, wholesale);
  }
}
