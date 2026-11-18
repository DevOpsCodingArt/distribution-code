import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { customers } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  makeDirectoryCode,
  mapDirectoryPgError,
  provisionCustomerPortalLoginInTx,
  writeDirectoryAuditLog,
} from "./directory-portal-helper";
import { listTradeDirectoryData } from "./directory-queries";
import { DirectoryDomainError, type AuditMetaInput, type TradeAccountDto } from "./types";
import {
  assertManageB2bPermission,
  isValidUuid,
  normalizePhone,
  optionalText,
  parseB2bTier,
  parseBoundedInt,
  parseChannelType,
  parseDecimal2,
  requireText,
} from "./validators";

async function findTradeAccountOrThrow(
  session: HydratedSessionPayload,
  id: string
): Promise<TradeAccountDto> {
  const payload = await listTradeDirectoryData(session);
  const found = payload.accounts.find((a) => a.id === id);
  if (!found) {
    throw new DirectoryDomainError("NOT_FOUND", "Trade account not found.", 404);
  }
  return found;
}

export async function createTradeAccount(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<TradeAccountDto> {
  assertManageB2bPermission(session);

  const shopOrBuyerName = requireText(body.shopOrBuyerName, "Business / Shop Name", 255);
  const ownerContactName = optionalText(body.ownerContactName, 150);
  const customerCode =
    optionalText(body.customerCode, 60)?.toUpperCase() ?? makeDirectoryCode("TRD");
  const phone = normalizePhone(body.phone, "Primary Phone");
  const whatsappPhone = body.whatsappPhone ? normalizePhone(body.whatsappPhone, "WhatsApp Phone") : null;
  const buyerTier = parseB2bTier(body.buyerTier, "BUSINESS_RETAILER");
  const channelType = parseChannelType(body.channelType, "GENERAL_TRADE_KIRANA");
  const taxRegistrationNo = optionalText(body.taxRegistrationNo, 100);
  const isTaxFiler = body.isTaxFiler === true;
  const address = optionalText(body.address, 500);
  const assignedRouteBeatId = isValidUuid(body.assignedRouteBeatId)
    ? body.assignedRouteBeatId.trim()
    : null;
  const visitSequenceOrder = parseBoundedInt(body.visitSequenceOrder, "Visit Sequence", 1, 9999, 1);
  const allowCreditBilling = body.allowCreditBilling !== false;
  const allowChequePayment = body.allowChequePayment !== false;
  const creditLimitAmount = parseDecimal2(body.creditLimitAmount, "Credit Limit", "50000.00");
  const creditAgingLimitDays = parseBoundedInt(body.creditAgingLimitDays, "Aging Days", 0, 365, 15);
  const maxOpenUnpaidBills = parseBoundedInt(body.maxOpenUnpaidBills, "Max Open Bills", 0, 100, 3);
  const maxAnnualDamageReturnPct = parseDecimal2(body.maxAnnualDamageReturnPct, "Return Cap %", "1.50");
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
          shopOrBuyerName,
          ownerContactName,
          phone,
          whatsappPhone,
          buyerTier,
          channelType,
          taxRegistrationNo,
          isTaxFiler,
          address,
          assignedRouteBeatId,
          visitSequenceOrder,
          allowCreditBilling,
          allowChequePayment,
          creditLimitAmount,
          creditAgingLimitDays,
          maxOpenUnpaidBills,
          maxAnnualDamageReturnPct,
          isVerifiedActive,
        })
        .returning({ id: customers.id });

      if (createPortalLogin) {
        await provisionCustomerPortalLoginInTx(tx, {
          tenantId: session.activeTenantId,
          branchId: session.activeBranchId,
          customerId: inserted.id,
          fullName: ownerContactName ?? shopOrBuyerName,
          phone,
          rawPassword: portalPassword,
          roleType: "B2B_RETAILER_BUYER",
        });
      }

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_TRADE_ACCOUNT",
        entityTable: "customers",
        entityId: inserted.id,
        newValues: { customerCode, shopOrBuyerName, buyerTier, phone, createPortalLogin },
        meta,
      });

      return inserted.id;
    } catch (err) {
      mapDirectoryPgError(err, `Customer code "${customerCode}" already exists.`);
    }
  });

  return findTradeAccountOrThrow(session, createdId);
}

export async function updateTradeAccount(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<TradeAccountDto> {
  assertManageB2bPermission(session);
  if (!isValidUuid(body.id)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Valid customer id is required.", 400);
  }
  const customerId = body.id.trim();

  await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.tenantId, session.activeTenantId)))
      .limit(1);

    if (!existing) {
      throw new DirectoryDomainError("NOT_FOUND", "Trade account not found.", 404);
    }

    const nextShopName =
      body.shopOrBuyerName !== undefined
        ? requireText(body.shopOrBuyerName, "Business / Shop Name", 255)
        : existing.shopOrBuyerName;
    const nextPhone =
      body.phone !== undefined ? normalizePhone(body.phone, "Primary Phone") : existing.phone;
    const nextTier =
      body.buyerTier !== undefined ? parseB2bTier(body.buyerTier) : parseB2bTier(existing.buyerTier);
    const nextOwner =
      body.ownerContactName !== undefined
        ? optionalText(body.ownerContactName, 150)
        : existing.ownerContactName;

    try {
      await tx
        .update(customers)
        .set({
          shopOrBuyerName: nextShopName,
          ownerContactName: nextOwner,
          phone: nextPhone,
          whatsappPhone:
            body.whatsappPhone !== undefined
              ? body.whatsappPhone
                ? normalizePhone(body.whatsappPhone, "WhatsApp Phone")
                : null
              : existing.whatsappPhone,
          buyerTier: nextTier,
          channelType:
            body.channelType !== undefined
              ? parseChannelType(body.channelType)
              : existing.channelType,
          taxRegistrationNo:
            body.taxRegistrationNo !== undefined
              ? optionalText(body.taxRegistrationNo, 100)
              : existing.taxRegistrationNo,
          isTaxFiler: body.isTaxFiler !== undefined ? body.isTaxFiler === true : existing.isTaxFiler,
          address: body.address !== undefined ? optionalText(body.address, 500) : existing.address,
          assignedRouteBeatId:
            body.assignedRouteBeatId !== undefined
              ? isValidUuid(body.assignedRouteBeatId)
                ? body.assignedRouteBeatId.trim()
                : null
              : existing.assignedRouteBeatId,
          visitSequenceOrder:
            body.visitSequenceOrder !== undefined
              ? parseBoundedInt(body.visitSequenceOrder, "Visit Sequence", 1, 9999, 1)
              : existing.visitSequenceOrder,
          allowCreditBilling:
            body.allowCreditBilling !== undefined
              ? body.allowCreditBilling === true
              : existing.allowCreditBilling,
          allowChequePayment:
            body.allowChequePayment !== undefined
              ? body.allowChequePayment === true
              : existing.allowChequePayment,
          creditLimitAmount:
            body.creditLimitAmount !== undefined
              ? parseDecimal2(body.creditLimitAmount, "Credit Limit")
              : existing.creditLimitAmount,
          creditAgingLimitDays:
            body.creditAgingLimitDays !== undefined
              ? parseBoundedInt(body.creditAgingLimitDays, "Aging Days", 0, 365, 15)
              : existing.creditAgingLimitDays,
          maxOpenUnpaidBills:
            body.maxOpenUnpaidBills !== undefined
              ? parseBoundedInt(body.maxOpenUnpaidBills, "Max Open Bills", 0, 100, 3)
              : existing.maxOpenUnpaidBills,
          hasChequeBounceLock:
            body.hasChequeBounceLock !== undefined
              ? body.hasChequeBounceLock === true
              : existing.hasChequeBounceLock,
          maxAnnualDamageReturnPct:
            body.maxAnnualDamageReturnPct !== undefined
              ? parseDecimal2(body.maxAnnualDamageReturnPct, "Return Cap %")
              : existing.maxAnnualDamageReturnPct,
          isVerifiedActive:
            body.isVerifiedActive !== undefined
              ? body.isVerifiedActive === true
              : existing.isVerifiedActive,
        })
        .where(eq(customers.id, existing.id));

      if (body.createPortalLogin === true) {
        await provisionCustomerPortalLoginInTx(tx, {
          tenantId: session.activeTenantId,
          branchId: session.activeBranchId,
          customerId: existing.id,
          fullName: nextOwner ?? nextShopName,
          phone: nextPhone,
          rawPassword: typeof body.portalPassword === "string" ? body.portalPassword : "",
          roleType: "B2B_RETAILER_BUYER",
        });
      }

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "UPDATE_TRADE_ACCOUNT",
        entityTable: "customers",
        entityId: existing.id,
        oldValues: {
          shopOrBuyerName: existing.shopOrBuyerName,
          buyerTier: existing.buyerTier,
          creditLimitAmount: existing.creditLimitAmount,
          isVerifiedActive: existing.isVerifiedActive,
        },
        newValues: {
          shopOrBuyerName: nextShopName,
          buyerTier: nextTier,
          isVerifiedActive: body.isVerifiedActive ?? existing.isVerifiedActive,
        },
        meta,
      });
    } catch (err) {
      mapDirectoryPgError(err, "Duplicate customer code or portal conflict.");
    }
  });

  return findTradeAccountOrThrow(session, customerId);
}
