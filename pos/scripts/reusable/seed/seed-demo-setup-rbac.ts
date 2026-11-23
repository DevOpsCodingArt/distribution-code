import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import {
  brandDivisions,
  tenantBranches,
  tenantBrandConfigs,
  tenantMemberships,
} from "@/db/schema/01-tenant-and-network";
import {
  permissionGroupItems,
  permissionGroups,
  permissions,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import { priceTierRules } from "@/db/schema/03-catalog-uom-pricing";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { hashSecret } from "@/lib/auth/password";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { DEMO_PRODUCTS, SPECIAL_MEDIA_URLS } from "./seed-demo-catalog-data";
import { DEMO_SUPPLIERS } from "./seed-demo-directory-data";
import { downloadAndUploadSeedMedia } from "./seed-media-helper";

export async function seedBrandingStaffRbac(
  session: HydratedSessionPayload,
  userByEmail: Map<string, string>
): Promise<number> {
  let uploaded = 0;
  const tenantId = session.activeTenantId;
  const existingLogo = await withTenantContext(tenantId, async (tx) => {
    const [b] = await tx.select({ primaryLogoUrl: tenantBrandConfigs.primaryLogoUrl }).from(tenantBrandConfigs).where(eq(tenantBrandConfigs.tenantId, tenantId)).limit(1);
    return b?.primaryLogoUrl ?? null;
  });

  const logoRes = await downloadAndUploadSeedMedia({
    session,
    category: "LOGO",
    candidateUrls: SPECIAL_MEDIA_URLS.companyLogo,
    existingKey: existingLogo,
  });
  if (logoRes.uploaded) uploaded += 1;

  const pinHash = hashSecret("1234");
  await withTenantContext(tenantId, async (tx) => {
    await tx.update(tenantBrandConfigs).set({ primaryLogoUrl: logoRes.objectKey }).where(eq(tenantBrandConfigs.tenantId, tenantId));

    const [br2] = await tx.select({ id: tenantBranches.id }).from(tenantBranches).where(and(eq(tenantBranches.tenantId, tenantId), eq(tenantBranches.branchCode, "LHR-BR-02"))).limit(1);
    if (!br2) {
      await tx.insert(tenantBranches).values({
        tenantId, branchCode: "LHR-BR-02", branchName: "Shah Alam Wholesale Cash & Carry Branch",
        city: "Lahore", isHeadOffice: false,
      });
    }

    for (const email of ["owner@almeezan.test", "ops@almeezan.test"]) {
      const uid = userByEmail.get(email);
      if (uid) {
        await tx.update(tenantMemberships).set({ managerOverridePinHash: pinHash }).where(and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.globalUserId, uid)));
      }
    }

    const [existingGroup] = await tx.select({ id: permissionGroups.id }).from(permissionGroups).where(and(eq(permissionGroups.tenantId, tenantId), eq(permissionGroups.groupName, "Senior Counter Cashier"))).limit(1);
    if (!existingGroup) {
      const [grp] = await tx.insert(permissionGroups).values({
        tenantId, groupName: "Senior Counter Cashier",
        description: "POS billing + Khata cash receipts + stock preemption", isSystemDefault: false,
      }).returning({ id: permissionGroups.id });
      const perms = await tx.select({ id: permissions.id, slug: permissions.slug }).from(permissions);
      const wanted = new Set(["pos.counter_bill", "pos.preempt_soft_lock", "orders.soft_lock", "khata.manage_ledgers", "pricing.view_wholesale"]);
      for (const p of perms) {
        if (wanted.has(p.slug)) {
          await tx.insert(permissionGroupItems).values({ tenantId, groupId: grp.id, permissionId: p.id }).onConflictDoNothing();
        }
      }
    }

    const posUid = userByEmail.get("pos@almeezan.test");
    if (posUid) {
      const [posMem] = await tx.select({ id: tenantMemberships.id }).from(tenantMemberships).where(and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.globalUserId, posUid))).limit(1);
      const [preemptPerm] = await tx.select({ id: permissions.id }).from(permissions).where(eq(permissions.slug, "pos.preempt_soft_lock")).limit(1);
      if (posMem && preemptPerm) {
        await tx.insert(userPermissionOverrides).values({
          tenantId, membershipId: posMem.id, permissionId: preemptPerm.id,
          isGranted: true, reason: "Senior cashier granted desk soft-lock preemption",
        }).onConflictDoNothing();
      }
    }
  });

  return uploaded;
}

export async function seedWarehousesAndSuppliers(
  tenantId: string,
  headBranchId: string,
  vanUserId: string | null
): Promise<{ mainGodownId: string; counterStoreId: string; vanWarehouseId: string; brandMap: Map<string, string> }> {
  return withTenantContext(tenantId, async (tx) => {
    const ensureWh = async (code: string, name: string, type: "MAIN_GODOWN" | "RETAIL_POS_STORE" | "VAN_VEHICLE", assignedUserId: string | null, plate: string | null) => {
      const [ex] = await tx.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.tenantId, tenantId), eq(warehouses.warehouseCode, code))).limit(1);
      if (ex) return ex.id;
      const [ins] = await tx.insert(warehouses).values({
        tenantId, branchId: headBranchId, warehouseCode: code, warehouseName: name,
        warehouseType: type, assignedVehicleUserId: assignedUserId, vehiclePlateNumber: plate, isActive: true,
      }).returning({ id: warehouses.id });
      return ins.id;
    };

    const existingMain = await tx.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.tenantId, tenantId), eq(warehouses.warehouseType, "MAIN_GODOWN"))).limit(1);
    const mainGodownId = existingMain[0]?.id ?? (await ensureWh("WH-MAIN-01", "Main Wholesale Godown", "MAIN_GODOWN", null, null));
    const counterStoreId = await ensureWh("WH-POS-01", "Front Counter POS Store", "RETAIL_POS_STORE", null, null);
    const vanWarehouseId = await ensureWh("WH-VAN-01", "Delivery Van LEB-9041", "VAN_VEHICLE", vanUserId, "LEB-9041");

    const existingDivs = await tx.select().from(brandDivisions).where(eq(brandDivisions.tenantId, tenantId));
    const brandMap = new Map(existingDivs.map((d) => [d.divisionName, d.id]));
    for (const spec of DEMO_PRODUCTS) {
      if (!brandMap.has(spec.brandName)) {
        const code = spec.brandName.replace(/[^A-Za-z]/g, "").slice(0, 6).toUpperCase();
        const [ins] = await tx.insert(brandDivisions).values({ tenantId, divisionCode: code, divisionName: spec.brandName, isActive: true }).returning();
        brandMap.set(spec.brandName, ins.id);
      }
    }

    for (const s of DEMO_SUPPLIERS) {
      const [ex] = await tx.select({ id: suppliers.id }).from(suppliers).where(and(eq(suppliers.tenantId, tenantId), eq(suppliers.supplierCode, s.code))).limit(1);
      if (!ex) {
        await tx.insert(suppliers).values({
          tenantId, brandDivisionId: brandMap.get(s.brand) ?? null, supplierCode: s.code,
          supplierName: s.name, contactPerson: s.contact, phone: s.phone, email: s.email,
          creditLimitGrantedBySupplier: s.creditLimit, currentPayableBalance: s.payable, isActive: true,
        });
      }
    }

    return { mainGodownId, counterStoreId, vanWarehouseId, brandMap };
  });
}

export async function ensureAllBuyerTierPrices(
  tenantId: string,
  productId: string,
  spec: { mrp: string; wholesale: string; cost: string }
): Promise<void> {
  const mrp = Number(spec.mrp);
  const ws = Number(spec.wholesale);
  const floor = Math.min(ws, Number(spec.cost));
  const today = new Date().toISOString().slice(0, 10);
  const tiers: Array<{
    tier: "END_USER_MRP" | "VIP_MEMBER" | "BUSINESS_RETAILER" | "WHOLESALER" | "SUB_DISTRIBUTOR" | "INSTITUTIONAL";
    std: string;
    minFloor: string;
  }> = [
    { tier: "END_USER_MRP", std: mrp.toFixed(2), minFloor: mrp.toFixed(2) },
    { tier: "VIP_MEMBER", std: Math.max(ws, mrp * 0.96).toFixed(2), minFloor: ws.toFixed(2) },
    { tier: "BUSINESS_RETAILER", std: ws.toFixed(2), minFloor: floor.toFixed(2) },
    { tier: "WHOLESALER", std: Math.max(floor, ws * 0.98).toFixed(2), minFloor: floor.toFixed(2) },
    { tier: "SUB_DISTRIBUTOR", std: Math.max(floor, ws * 0.96).toFixed(2), minFloor: floor.toFixed(2) },
    { tier: "INSTITUTIONAL", std: ws.toFixed(2), minFloor: floor.toFixed(2) },
  ];

  await withTenantContext(tenantId, async (tx) => {
    const existing = await tx
      .select({ id: priceTierRules.id, buyerTier: priceTierRules.buyerTier })
      .from(priceTierRules)
      .where(and(eq(priceTierRules.tenantId, tenantId), eq(priceTierRules.productId, productId)));
    const exMap = new Map(existing.map((r) => [r.buyerTier, r.id]));

    for (const t of tiers) {
      const exId = exMap.get(t.tier);
      if (exId) {
        await tx
          .update(priceTierRules)
          .set({ standardTierUnitPrice: t.std, minSellingFloorPrice: t.minFloor, isActive: true })
          .where(eq(priceTierRules.id, exId));
      } else {
        await tx.insert(priceTierRules).values({
          tenantId,
          productId,
          buyerTier: t.tier,
          standardTierUnitPrice: t.std,
          minSellingFloorPrice: t.minFloor,
          effectiveFrom: today,
          isActive: true,
        });
      }
    }
  });
}
