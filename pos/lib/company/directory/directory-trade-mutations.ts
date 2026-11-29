import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { customers } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import {
  cleanupReplacedKeys,
  makeDirectoryCode,
  mapDirectoryPgError,
  provisionCustomerPortalLoginInTx,
  sanitizeCustomerMediaKey,
  writeDirectoryAuditLog,
} from "./directory-portal-helper";
import { getSingleTradeAccountById } from "./directory-queries";
import { tradeAccountFormSchema, validateWithSchema } from "./directory-zod";
import { DirectoryDomainError, type AuditMetaInput, type TradeAccountDto } from "./types";
import { assertManageB2bPermission, isValidUuid } from "./validators";

async function findTradeAccountOrThrow(
  session: HydratedSessionPayload,
  id: string
): Promise<TradeAccountDto> {
  const found = await getSingleTradeAccountById(session, id);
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

  const parsed = validateWithSchema(tradeAccountFormSchema, { ...body, hasPortalLogin: false });
  if (!parsed.ok) {
    throw new DirectoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  }
  const v = parsed.data;
  // Unguessable CSPRNG code generated server-side; client cannot choose or forge customerCode.
  const customerCode = makeDirectoryCode("TRD");
  const shopPhotoUrl = sanitizeCustomerMediaKey(session, v.shopPhotoUrl, "customers");
  const documentPhotoUrl = sanitizeCustomerMediaKey(session, v.documentPhotoUrl, "customer-docs");
  const portalAvatarUrl = sanitizeCustomerMediaKey(session, v.portalAvatarUrl, "avatars");

  const createdId = await withTenantContext(session.activeTenantId, async (tx) => {
    try {
      const [inserted] = await tx
        .insert(customers)
        .values({
          tenantId: session.activeTenantId,
          customerCode,
          shopOrBuyerName: v.shopOrBuyerName,
          ownerContactName: v.ownerContactName,
          phone: v.phone,
          whatsappPhone: v.whatsappPhone,
          buyerTier: v.buyerTier,
          channelType: v.channelType,
          taxRegistrationNo: v.taxRegistrationNo,
          isTaxFiler: v.isTaxFiler,
          address: v.address,
          assignedRouteBeatId: v.assignedRouteBeatId,
          visitSequenceOrder: v.visitSequenceOrder,
          allowCreditBilling: v.allowCreditBilling,
          allowChequePayment: v.allowChequePayment,
          creditLimitAmount: v.creditLimitAmount,
          creditAgingLimitDays: v.creditAgingLimitDays,
          maxOpenUnpaidBills: v.maxOpenUnpaidBills,
          maxAnnualDamageReturnPct: v.maxAnnualDamageReturnPct,
          shopPhotoUrl,
          documentPhotoUrl,
          isVerifiedActive: v.isVerifiedActive,
        })
        .returning({ id: customers.id });

      if (v.createPortalLogin) {
        await provisionCustomerPortalLoginInTx(tx, {
          tenantId: session.activeTenantId,
          branchId: session.activeBranchId,
          customerId: inserted.id,
          fullName: v.ownerContactName ?? v.shopOrBuyerName,
          phone: v.phone,
          email: v.portalEmail,
          avatarUrl: portalAvatarUrl,
          rawPassword: v.portalPassword,
          roleType: "B2B_RETAILER_BUYER",
        });
      }

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_TRADE_ACCOUNT",
        entityTable: "customers",
        entityId: inserted.id,
        newValues: { customerCode, shopOrBuyerName: v.shopOrBuyerName, buyerTier: v.buyerTier, phone: v.phone, createPortalLogin: v.createPortalLogin },
        meta,
      });

      return inserted.id;
    } catch (err) {
      mapDirectoryPgError(err, "Duplicate trade account phone, email, or generated code conflict.");
    }
  });

  await invalidateTenantTags(session.activeTenantId, ["directory", "sales", "khata"]);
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

  const replacedMedia = await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.tenantId, session.activeTenantId)))
      .limit(1);

    if (!existing) {
      throw new DirectoryDomainError("NOT_FOUND", "Trade account not found.", 404);
    }

    const [existingPortal] = await tx
      .select({ email: globalUsers.email, avatarUrl: globalUsers.avatarUrl })
      .from(tenantMemberships)
      .innerJoin(globalUsers, eq(globalUsers.id, tenantMemberships.globalUserId))
      .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.linkedCustomerId, existing.id)))
      .limit(1);

    const parsed = validateWithSchema(tradeAccountFormSchema, {
      shopOrBuyerName: existing.shopOrBuyerName,
      ownerContactName: existing.ownerContactName,
      phone: existing.phone,
      whatsappPhone: existing.whatsappPhone,
      buyerTier: existing.buyerTier,
      channelType: existing.channelType,
      taxRegistrationNo: existing.taxRegistrationNo,
      isTaxFiler: existing.isTaxFiler,
      address: existing.address,
      assignedRouteBeatId: existing.assignedRouteBeatId,
      visitSequenceOrder: existing.visitSequenceOrder,
      allowCreditBilling: existing.allowCreditBilling,
      allowChequePayment: existing.allowChequePayment,
      creditLimitAmount: existing.creditLimitAmount,
      creditAgingLimitDays: existing.creditAgingLimitDays,
      maxOpenUnpaidBills: existing.maxOpenUnpaidBills,
      hasChequeBounceLock: existing.hasChequeBounceLock,
      maxAnnualDamageReturnPct: existing.maxAnnualDamageReturnPct,
      shopPhotoUrl: existing.shopPhotoUrl,
      documentPhotoUrl: existing.documentPhotoUrl,
      isVerifiedActive: existing.isVerifiedActive,
      portalEmail: existingPortal?.email ?? "",
      portalAvatarUrl: existingPortal?.avatarUrl ?? null,
      ...body,
      hasPortalLogin: Boolean(existingPortal),
    });
    if (!parsed.ok) {
      throw new DirectoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
    }
    const v = parsed.data;

    const nextShopPhoto =
      body.shopPhotoUrl !== undefined ? sanitizeCustomerMediaKey(session, v.shopPhotoUrl, "customers") : undefined;
    const nextDocPhoto =
      body.documentPhotoUrl !== undefined
        ? sanitizeCustomerMediaKey(session, v.documentPhotoUrl, "customer-docs")
        : undefined;
    const nextPortalAvatar =
      body.portalAvatarUrl !== undefined
        ? sanitizeCustomerMediaKey(session, v.portalAvatarUrl, "avatars", existingPortal?.avatarUrl ?? null)
        : undefined;

    try {
      await tx
        .update(customers)
        .set({
          shopOrBuyerName: v.shopOrBuyerName,
          ownerContactName: v.ownerContactName,
          phone: v.phone,
          whatsappPhone: v.whatsappPhone,
          buyerTier: v.buyerTier,
          channelType: v.channelType,
          taxRegistrationNo: v.taxRegistrationNo,
          isTaxFiler: v.isTaxFiler,
          address: v.address,
          assignedRouteBeatId: v.assignedRouteBeatId,
          visitSequenceOrder: v.visitSequenceOrder,
          allowCreditBilling: v.allowCreditBilling,
          allowChequePayment: v.allowChequePayment,
          creditLimitAmount: v.creditLimitAmount,
          creditAgingLimitDays: v.creditAgingLimitDays,
          maxOpenUnpaidBills: v.maxOpenUnpaidBills,
          hasChequeBounceLock: v.hasChequeBounceLock ?? existing.hasChequeBounceLock,
          maxAnnualDamageReturnPct: v.maxAnnualDamageReturnPct,
          shopPhotoUrl: nextShopPhoto !== undefined ? nextShopPhoto : existing.shopPhotoUrl,
          documentPhotoUrl: nextDocPhoto !== undefined ? nextDocPhoto : existing.documentPhotoUrl,
          isVerifiedActive: v.isVerifiedActive,
        })
        .where(eq(customers.id, existing.id));

      let prevPortalAvatar: string | null = null;
      if (v.createPortalLogin) {
        const portalRes = await provisionCustomerPortalLoginInTx(tx, {
          tenantId: session.activeTenantId,
          branchId: session.activeBranchId,
          customerId: existing.id,
          fullName: v.ownerContactName ?? v.shopOrBuyerName,
          phone: v.phone,
          email: body.portalEmail !== undefined ? v.portalEmail : undefined,
          avatarUrl: nextPortalAvatar,
          rawPassword: v.portalPassword,
          roleType: "B2B_RETAILER_BUYER",
        });
        prevPortalAvatar = portalRes.previousAvatarUrl;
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
          shopOrBuyerName: v.shopOrBuyerName,
          buyerTier: v.buyerTier,
          isVerifiedActive: v.isVerifiedActive,
        },
        meta,
      });

      return {
        oldKeys: [
          nextShopPhoto !== undefined ? existing.shopPhotoUrl : null,
          nextDocPhoto !== undefined ? existing.documentPhotoUrl : null,
          nextPortalAvatar !== undefined ? prevPortalAvatar : null,
        ],
        newKeys: [nextShopPhoto, nextDocPhoto, nextPortalAvatar],
      };
    } catch (err) {
      mapDirectoryPgError(err, "Duplicate customer code, email, or portal conflict.");
    }
  });

  await cleanupReplacedKeys(session, replacedMedia.oldKeys, replacedMedia.newKeys);
  await invalidateTenantTags(session.activeTenantId, ["directory", "sales", "khata"]);
  return findTradeAccountOrThrow(session, customerId);
}
