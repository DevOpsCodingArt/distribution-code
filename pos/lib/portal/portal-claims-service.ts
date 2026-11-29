import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { salesInvoices, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { customerClaimLines, customerClaimsRma } from "@/db/schema/07-bidirectional-claims";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { makeSalesCode } from "@/lib/company/sales/sales-route-helpers";
import { fromCents, fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { dispatchNotificationSafe, scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { listPortalClaimsWorkspace } from "./portal-claims-queries";
import { pickPortalFulfillmentWarehouseInTx, type PortalSessionContext } from "./portal-guard";
import {
  PortalDomainError,
  type PortalAuditMeta,
  type PortalClaimCategory,
} from "./portal-types";

export { listPortalClaimsWorkspace };

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

const ALLOWED_CLAIM_CATEGORIES = new Set<PortalClaimCategory>([
  "TRANSIT_DAMAGE_LEAKAGE",
  "SHORT_DELIVERY",
  "WRONG_SKU_OR_BATCH",
  "EXPIRED_OR_NEAR_EXPIRY",
  "MANUFACTURING_DEFECT",
  "PRODUCT_RECALL",
  "POS_COUNTER_EXCHANGE",
  "RATE_OR_SCHEME_OMISSION",
]);

export async function submitPortalClaim(
  ctx: PortalSessionContext,
  body: Record<string, unknown>,
  meta: PortalAuditMeta
): Promise<{ claimId: string; rmaNumber: string; totalClaimedGrossAmount: string }> {
  const invoiceId = typeof body.invoiceId === "string" ? body.invoiceId.trim() : "";
  const productId = typeof body.productId === "string" ? body.productId.trim() : "";
  const batchId = typeof body.batchId === "string" ? body.batchId.trim() : "";
  const rawCategory = typeof body.claimCategory === "string" ? body.claimCategory.trim().toUpperCase() : "";
  const claimedQtyNum = Number(body.claimedBaseQty);
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 400) : "";
  const photoKey =
    typeof body.photoKey === "string" && body.photoKey.trim().length > 0
      ? body.photoKey.trim().slice(0, 300)
      : null;

  if (!invoiceId || !productId || !batchId) {
    throw new PortalDomainError("VALIDATION_ERROR", "Invoice, product, and batch are required.", 400);
  }
  if (!ALLOWED_CLAIM_CATEGORIES.has(rawCategory as PortalClaimCategory)) {
    throw new PortalDomainError("VALIDATION_ERROR", "Invalid claim category.", 400);
  }
  if (!Number.isFinite(claimedQtyNum) || claimedQtyNum <= 0) {
    throw new PortalDomainError("VALIDATION_ERROR", "Claimed quantity must be greater than zero.", 400);
  }

  const tenantId = ctx.session.activeTenantId;
  const txOut = await withTenantContext(tenantId, async (tx) => {
    const [invRow] = await tx
      .select({
        id: salesInvoices.id,
        salesOrderId: salesInvoices.salesOrderId,
        warehouseId: salesOrders.warehouseId,
      })
      .from(salesInvoices)
      .innerJoin(salesOrders, eq(salesInvoices.salesOrderId, salesOrders.id))
      .where(
        and(
          eq(salesInvoices.id, invoiceId),
          eq(salesInvoices.tenantId, tenantId),
          eq(salesInvoices.customerId, ctx.customerId)
        )
      )
      .limit(1);

    if (!invRow) {
      throw new PortalDomainError("NOT_FOUND", "Original invoice not found for your account.", 404);
    }

    const [origLine] = await tx
      .select()
      .from(salesOrderLines)
      .where(
        and(
          eq(salesOrderLines.tenantId, tenantId),
          eq(salesOrderLines.salesOrderId, invRow.salesOrderId),
          eq(salesOrderLines.productId, productId),
          eq(salesOrderLines.allocatedBatchId, batchId)
        )
      )
      .limit(1);

    if (!origLine) {
      throw new PortalDomainError(
        "BATCH_NOT_PURCHASED",
        "Selected product/batch was not billed on that invoice.",
        400
      );
    }

    const claimedScale4 = toScale4(claimedQtyNum.toFixed(4));
    const orderedScale4 = toScale4(origLine.orderedBaseQty);
    if (claimedScale4 > orderedScale4) {
      throw new PortalDomainError(
        "QTY_EXCEEDS_INVOICE",
        `Claimed quantity cannot exceed billed quantity (${origLine.orderedBaseQty}).`,
        400
      );
    }

    const unitCents = toCents(origLine.effectiveNetUnitPriceAfterScheme);
    const grossCents = roundDivHalfUp(unitCents * claimedScale4, BI_SCALE4);
    if (grossCents <= BI_ZERO) {
      throw new PortalDomainError("VALIDATION_ERROR", "Claimed amount must be greater than zero.", 400);
    }

    const wh = invRow.warehouseId
      ? { id: invRow.warehouseId }
      : await pickPortalFulfillmentWarehouseInTx(tx, tenantId);
    const rmaNumber = makeSalesCode("RMA");

    const [claim] = await tx
      .insert(customerClaimsRma)
      .values({
        tenantId,
        warehouseId: wh.id,
        customerId: ctx.customerId,
        originalInvoiceId: invRow.id,
        rmaNumber,
        initiatedChannel: "B2B_RETAILER_PORTAL",
        settlementSpeedMode: "WAREHOUSE_INSPECTION_REQUIRED",
        claimCategory: rawCategory as PortalClaimCategory,
        status: "INITIATED",
        settlementMethod: "CREDIT_NOTE_TO_KHATA",
        totalClaimedGrossAmount: fromCents(grossCents),
        rejectionOrInspectionNotes: notes || null,
      })
      .returning({ id: customerClaimsRma.id, rmaNumber: customerClaimsRma.rmaNumber });

    await tx.insert(customerClaimLines).values({
      tenantId,
      customerClaimId: claim.id,
      productId,
      batchId,
      batchPurchaseVerified: true,
      claimedBaseQty: fromScale4(claimedScale4),
      originalStandardUnitPrice: origLine.standardTierUnitPrice,
      originalNetBilledUnitPriceAfterScheme: origLine.effectiveNetUnitPriceAfterScheme,
      mandatoryEvidencePhotoUrls: photoKey ? [photoKey] : [],
      inspectionDisposition: "PENDING_INSPECTION",
    });

    await tx.insert(immutableAuditLogs).values({
      tenantId,
      actorUserId: ctx.session.userId,
      moduleName: "portal",
      actionType: "PORTAL_CLAIM_SUBMITTED",
      entityTable: "customer_claims_rma",
      entityId: claim.id,
      newValues: {
        rmaNumber: claim.rmaNumber,
        invoiceId,
        productId,
        batchId,
        claimedBaseQty: fromScale4(claimedScale4),
        totalClaimedGrossAmount: fromCents(grossCents),
      },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });

    return {
      claimId: claim.id,
      rmaNumber: claim.rmaNumber,
      totalClaimedGrossAmount: fromCents(grossCents),
    };
  });

  await invalidateTenantTags(tenantId, ["dashboard", "sales"]);

  scheduleNotificationsAfter(async () => {
    await dispatchNotificationSafe({
      tenantId,
      eventType: "CLAIM_SUBMITTED",
      severity: "WARNING",
      title: `New Retailer Claim: ${txOut.rmaNumber}`,
      message: `${ctx.session.fullName} submitted RMA ${txOut.rmaNumber} for Rs. ${txOut.totalClaimedGrossAmount}.`,
      targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER", "CLAIMS_INSPECTOR"],
      entityType: "customer_claim",
      entityId: txOut.claimId,
      actionUrl: "/company/rbac?tab=APPROVALS",
    });
  });

  return txOut;
}
