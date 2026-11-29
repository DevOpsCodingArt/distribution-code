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
import { getSingleConsumerById } from "./directory-queries";
import { directConsumerFormSchema, validateWithSchema } from "./directory-zod";
import { DirectoryDomainError, type AuditMetaInput, type DirectConsumerDto } from "./types";
import { assertManageB2cPermission, isValidUuid } from "./validators";

async function findConsumerOrThrow(
  session: HydratedSessionPayload,
  consumerId: string
): Promise<DirectConsumerDto> {
  const found = await getSingleConsumerById(session, consumerId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Consumer not found.", 404);
  return found;
}

export async function createDirectConsumer(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<DirectConsumerDto> {
  assertManageB2cPermission(session);

  const parsed = validateWithSchema(directConsumerFormSchema, { ...body, hasPortalLogin: false });
  if (!parsed.ok) {
    throw new DirectoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  }
  const v = parsed.data;
  const customerCode = makeDirectoryCode("CON");
  const photoUrl = sanitizeCustomerMediaKey(session, v.photoUrl, "customers");
  const documentPhotoUrl = sanitizeCustomerMediaKey(session, v.documentPhotoUrl, "customer-docs");
  const portalAvatarUrl = sanitizeCustomerMediaKey(session, v.portalAvatarUrl, "avatars");

  const createdId = await withTenantContext(session.activeTenantId, async (tx) => {
    try {
      const [inserted] = await tx
        .insert(customers)
        .values({
          tenantId: session.activeTenantId,
          customerCode,
          shopOrBuyerName: v.fullName,
          ownerContactName: v.fullName,
          phone: v.phone,
          whatsappPhone: v.whatsappPhone,
          buyerTier: v.buyerTier,
          channelType: "WALK_IN_END_USER",
          taxRegistrationNo: v.taxRegistrationNo,
          isTaxFiler: v.isTaxFiler,
          address: v.address,
          allowCreditBilling: v.allowCreditBilling,
          allowChequePayment: v.allowChequePayment,
          creditLimitAmount: v.creditLimitAmount,
          creditAgingLimitDays: v.creditAgingLimitDays,
          maxOpenUnpaidBills: v.maxOpenUnpaidBills,
          maxAnnualDamageReturnPct: v.maxAnnualDamageReturnPct,
          loyaltyPointsBalance: v.loyaltyPointsBalance,
          shopPhotoUrl: photoUrl,
          documentPhotoUrl,
          isVerifiedActive: v.isVerifiedActive,
        })
        .returning({ id: customers.id });

      if (v.createPortalLogin) {
        await provisionCustomerPortalLoginInTx(tx, {
          tenantId: session.activeTenantId,
          branchId: session.activeBranchId,
          customerId: inserted.id,
          fullName: v.fullName,
          phone: v.phone,
          email: v.portalEmail,
          avatarUrl: portalAvatarUrl,
          rawPassword: v.portalPassword,
          roleType: "B2C_END_USER_BUYER",
        });
      }

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_DIRECT_CONSUMER",
        entityTable: "customers",
        entityId: inserted.id,
        newValues: { customerCode, fullName: v.fullName, buyerTier: v.buyerTier, phone: v.phone, createPortalLogin: v.createPortalLogin },
        meta,
      });

      return inserted.id;
    } catch (err) {
      mapDirectoryPgError(err, "Duplicate consumer phone, email, or generated code conflict.");
    }
  });

  await invalidateTenantTags(session.activeTenantId, ["directory", "sales", "khata"]);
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

  const replacedMedia = await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(customers)
      .where(and(eq(customers.id, consumerId), eq(customers.tenantId, session.activeTenantId)))
      .limit(1);

    if (!existing) throw new DirectoryDomainError("NOT_FOUND", "Consumer not found.", 404);

    const [existingPortal] = await tx
      .select({ email: globalUsers.email, avatarUrl: globalUsers.avatarUrl })
      .from(tenantMemberships)
      .innerJoin(globalUsers, eq(globalUsers.id, tenantMemberships.globalUserId))
      .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.linkedCustomerId, existing.id)))
      .limit(1);

    const parsed = validateWithSchema(directConsumerFormSchema, {
      fullName: existing.shopOrBuyerName,
      phone: existing.phone,
      whatsappPhone: existing.whatsappPhone,
      buyerTier: existing.buyerTier,
      taxRegistrationNo: existing.taxRegistrationNo,
      isTaxFiler: existing.isTaxFiler,
      address: existing.address,
      allowCreditBilling: existing.allowCreditBilling,
      allowChequePayment: existing.allowChequePayment,
      creditLimitAmount: existing.creditLimitAmount,
      creditAgingLimitDays: existing.creditAgingLimitDays,
      maxOpenUnpaidBills: existing.maxOpenUnpaidBills,
      hasChequeBounceLock: existing.hasChequeBounceLock,
      maxAnnualDamageReturnPct: existing.maxAnnualDamageReturnPct,
      loyaltyPointsBalance: existing.loyaltyPointsBalance,
      photoUrl: existing.shopPhotoUrl,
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

    const nextPhoto =
      body.photoUrl !== undefined ? sanitizeCustomerMediaKey(session, v.photoUrl, "customers") : undefined;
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
          shopOrBuyerName: v.fullName,
          ownerContactName: v.fullName,
          phone: v.phone,
          whatsappPhone: v.whatsappPhone,
          buyerTier: v.buyerTier,
          taxRegistrationNo: v.taxRegistrationNo,
          isTaxFiler: v.isTaxFiler,
          address: v.address,
          allowCreditBilling: v.allowCreditBilling,
          allowChequePayment: v.allowChequePayment,
          creditLimitAmount: v.creditLimitAmount,
          creditAgingLimitDays: v.creditAgingLimitDays,
          maxOpenUnpaidBills: v.maxOpenUnpaidBills,
          hasChequeBounceLock: v.hasChequeBounceLock ?? existing.hasChequeBounceLock,
          maxAnnualDamageReturnPct: v.maxAnnualDamageReturnPct,
          loyaltyPointsBalance: v.loyaltyPointsBalance,
          shopPhotoUrl: nextPhoto !== undefined ? nextPhoto : existing.shopPhotoUrl,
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
          fullName: v.fullName,
          phone: v.phone,
          email: body.portalEmail !== undefined ? v.portalEmail : undefined,
          avatarUrl: nextPortalAvatar,
          rawPassword: v.portalPassword,
          roleType: "B2C_END_USER_BUYER",
        });
        prevPortalAvatar = portalRes.previousAvatarUrl;
      }

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "UPDATE_DIRECT_CONSUMER",
        entityTable: "customers",
        entityId: existing.id,
        oldValues: { fullName: existing.shopOrBuyerName, buyerTier: existing.buyerTier, isVerifiedActive: existing.isVerifiedActive },
        newValues: { fullName: v.fullName, buyerTier: v.buyerTier, isVerifiedActive: v.isVerifiedActive },
        meta,
      });

      return {
        oldKeys: [
          nextPhoto !== undefined ? existing.shopPhotoUrl : null,
          nextDocPhoto !== undefined ? existing.documentPhotoUrl : null,
          nextPortalAvatar !== undefined ? prevPortalAvatar : null,
        ],
        newKeys: [nextPhoto, nextDocPhoto, nextPortalAvatar],
      };
    } catch (err) {
      mapDirectoryPgError(err, "Duplicate consumer code, email, or portal conflict.");
    }
  });

  await cleanupReplacedKeys(session, replacedMedia.oldKeys, replacedMedia.newKeys);
  await invalidateTenantTags(session.activeTenantId, ["directory", "sales", "khata"]);
  return findConsumerOrThrow(session, consumerId);
}
