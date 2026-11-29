import { and, asc, eq } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { brandDivisions, globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { createQuickWarehouse, receiveSupplyBatch } from "@/lib/company/inventory/batch-stock-service";
import { createStorefrontProduct, saveProductUom } from "@/lib/company/inventory/catalog-service";
import type { UomLevel } from "@/lib/company/inventory/inventory-types";

const META = { ipAddress: "127.0.0.1", deviceInfo: "seed-storefront-products" };

function daysFromTodayYmd(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

interface SeedProductSpec {
  productName: string;
  categoryName: string;
  brandName: string;
  baseUom: UomLevel;
  barcode: string;
  mrp: string;
  wholesale: string;
  cost: string;
  trackExpiry: boolean;
  policyDays: number;
  cartonFactor?: string;
  batches: Array<{
    lot: string;
    qty: string;
    daysLeft: number | null;
    clearance?: string;
    shortDecision?: "NORMAL" | "ACCEPT_SALEABLE";
  }>;
}

const CATALOG_SPECS: readonly SeedProductSpec[] = [
  {
    productName: "Dalda Fortified Cooking Oil 1L Pouch",
    categoryName: "Cooking Oil",
    brandName: "Dalda Foods",
    baseUom: "PIECE",
    barcode: "8961014002001",
    mrp: "540.00",
    wholesale: "495.00",
    cost: "460.00",
    trackExpiry: true,
    policyDays: 90,
    cartonFactor: "12",
    batches: [{ lot: "LOT-DLD-260", qty: "170", daysLeft: 260 }],
  },
  {
    productName: "Olper's Full Cream Milk 1000ml",
    categoryName: "Dairy",
    brandName: "Engro Foods",
    baseUom: "PIECE",
    barcode: "8964000122002",
    mrp: "280.00",
    wholesale: "258.00",
    cost: "235.00",
    trackExpiry: true,
    policyDays: 90,
    cartonFactor: "12",
    batches: [
      { lot: "LOT-OLP-S18", qty: "42", daysLeft: 18, clearance: "245.00", shortDecision: "ACCEPT_SALEABLE" },
      { lot: "LOT-OLP-L190", qty: "180", daysLeft: 190 },
    ],
  },
  {
    productName: "Tapal Danedar Black Tea 450g Pack",
    categoryName: "Beverages",
    brandName: "Tapal Tea",
    baseUom: "PIECE",
    barcode: "8961002341003",
    mrp: "720.00",
    wholesale: "675.00",
    cost: "620.00",
    trackExpiry: true,
    policyDays: 90,
    cartonFactor: "24",
    batches: [{ lot: "LOT-TPL-310", qty: "310", daysLeft: 310 }],
  },
  {
    productName: "Shan Special Bombay Biryani Masala 50g",
    categoryName: "Spices",
    brandName: "Shan Foods",
    baseUom: "PIECE",
    barcode: "8962001099004",
    mrp: "130.00",
    wholesale: "112.00",
    cost: "98.00",
    trackExpiry: true,
    policyDays: 90,
    batches: [],
  },
  {
    productName: "Hamdard Rooh Afza Sharbat 800ml",
    categoryName: "Beverages",
    brandName: "Hamdard",
    baseUom: "PIECE",
    barcode: "8961000015005",
    mrp: "390.00",
    wholesale: "365.00",
    cost: "330.00",
    trackExpiry: true,
    policyDays: 90,
    cartonFactor: "12",
    batches: [
      { lot: "LOT-HRD-S24", qty: "85", daysLeft: 24, clearance: "350.00", shortDecision: "ACCEPT_SALEABLE" },
    ],
  },
  {
    productName: "National Tomato Ketchup Dispenser 950g",
    categoryName: "Condiments",
    brandName: "National Foods",
    baseUom: "PIECE",
    barcode: "8962004510006",
    mrp: "460.00",
    wholesale: "420.00",
    cost: "385.00",
    trackExpiry: true,
    policyDays: 90,
    batches: [{ lot: "LOT-NAT-210", qty: "124", daysLeft: 210 }],
  },
  {
    productName: "Mezan Canola Cooking Oil 5L Bottle",
    categoryName: "Cooking Oil",
    brandName: "Mezan Group",
    baseUom: "PIECE",
    barcode: "8961019803007",
    mrp: "2650.00",
    wholesale: "2520.00",
    cost: "2400.00",
    trackExpiry: true,
    policyDays: 90,
    batches: [{ lot: "LOT-MZN-290", qty: "68", daysLeft: 290 }],
  },
  {
    productName: "Mitchell's Golden Mixed Fruit Jam 450g",
    categoryName: "Spreads",
    brandName: "Mitchell's",
    baseUom: "PIECE",
    barcode: "8963001205008",
    mrp: "360.00",
    wholesale: "330.00",
    cost: "295.00",
    trackExpiry: true,
    policyDays: 90,
    batches: [
      { lot: "LOT-JAM-S12", qty: "29", daysLeft: 12, clearance: "310.00", shortDecision: "ACCEPT_SALEABLE" },
      { lot: "LOT-JAM-L220", qty: "70", daysLeft: 220 },
    ],
  },
  {
    productName: "Surf Excel Matic Liquid Detergent 1L",
    categoryName: "Household",
    brandName: "Unilever",
    baseUom: "PIECE",
    barcode: "8961017001009",
    mrp: "690.00",
    wholesale: "640.00",
    cost: "590.00",
    trackExpiry: false,
    policyDays: 90,
    cartonFactor: "12",
    batches: [{ lot: "LOT-SRF-01", qty: "95", daysLeft: null }],
  },
  {
    productName: "Lifebuoy Total Care Soap 115g Pack of 3",
    categoryName: "Personal Care",
    brandName: "Unilever",
    baseUom: "PIECE",
    barcode: "8961017002010",
    mrp: "320.00",
    wholesale: "292.00",
    cost: "265.00",
    trackExpiry: true,
    policyDays: 90,
    batches: [{ lot: "LOT-LFB-420", qty: "140", daysLeft: 420 }],
  },
];

async function runSeed(): Promise<void> {
  const [tenant] = await db.select().from(tenants).where(eq(tenants.status, "ACTIVE")).orderBy(asc(tenants.createdAt)).limit(1);
  if (!tenant) throw new Error("No active tenant found. Run seed-initial-tenant.ts first.");

  const [membership] = await db
    .select({ member: tenantMemberships, user: globalUsers })
    .from(tenantMemberships)
    .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
    .where(and(eq(tenantMemberships.tenantId, tenant.id), eq(tenantMemberships.roleType, "OWNER_CEO"), eq(tenantMemberships.isActive, true)))
    .limit(1);
  if (!membership) throw new Error(`No active OWNER_CEO membership found for tenant ${tenant.slug}.`);

  const [branch] = await db
    .select()
    .from(tenantBranches)
    .where(eq(tenantBranches.tenantId, tenant.id))
    .orderBy(asc(tenantBranches.createdAt))
    .limit(1);

  const session: HydratedSessionPayload = {
    userId: membership.user.id,
    fullName: membership.user.fullName,
    email: membership.user.email,
    phone: membership.user.phone,
    isPlatformSuperAdmin: false,
    membershipId: membership.member.id,
    activeTenantId: tenant.id,
    activeTenantSlug: tenant.slug,
    activeTenantTradeName: tenant.tradeName,
    activeBranchId: membership.member.branchId ?? branch?.id ?? null,
    activeBranchName: branch?.branchName ?? "Head Office",
    roleType: "OWNER_CEO",
    employeeCode: membership.member.employeeCode,
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS.OWNER_CEO],
    homeRoute: "/company/inventory",
    brandConfig: { displayBrandName: tenant.tradeName, themePrimaryHex: "#2563EB", themeSecondaryHex: "#0F172A", enablePosCounter: true, enableOrderTakerSfa: true, enableB2bRetailerPortal: true, enableB2cEndUserPortal: true },
    availableTenants: [],
  };

  let warehouseId = await withTenantContext(tenant.id, async (tx) => {
    const [wh] = await tx.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.tenantId, tenant.id), eq(warehouses.isActive, true))).limit(1);
    return wh?.id ?? null;
  });
  if (!warehouseId) {
    const createdWh = await createQuickWarehouse(session, { warehouseName: "Main Godown" }, META);
    warehouseId = createdWh.id;
  }

  const brandMap = await withTenantContext(tenant.id, async (tx) => {
    const existingDivs = await tx.select().from(brandDivisions).where(eq(brandDivisions.tenantId, tenant.id));
    const map = new Map(existingDivs.map((d) => [d.divisionName, d.id]));
    for (const spec of CATALOG_SPECS) {
      if (!map.has(spec.brandName)) {
        const code = spec.brandName.replace(/[^A-Za-z]/g, "").slice(0, 5).toUpperCase();
        const [ins] = await tx.insert(brandDivisions).values({ tenantId: tenant.id, divisionCode: code, divisionName: spec.brandName, isActive: true }).returning();
        map.set(spec.brandName, ins.id);
      }
    }
    return map;
  });

  const existingNames = await withTenantContext(tenant.id, async (tx) => {
    const rows = await tx.select({ productName: products.productName }).from(products).where(eq(products.tenantId, tenant.id));
    return new Set(rows.map((r) => r.productName));
  });

  let createdCount = 0;
  for (const spec of CATALOG_SPECS) {
    if (existingNames.has(spec.productName)) continue;
    const created = await createStorefrontProduct(session, {
      productName: spec.productName,
      categoryName: spec.categoryName,
      brandDivisionId: brandMap.get(spec.brandName) ?? null,
      baseUom: spec.baseUom,
      primaryBarcode: spec.barcode,
      retailMrpPrice: spec.mrp,
      wholesalePrice: spec.wholesale,
      trackBatchAndExpiry: spec.trackExpiry,
      minShelfLifePolicyDays: spec.policyDays,
      isActive: true,
    }, META);
    createdCount += 1;

    if (spec.cartonFactor) {
      await saveProductUom(session, { productId: created.id, uomName: "MASTER_CARTON", conversionToBaseQty: spec.cartonFactor }, META);
    }
    for (const bat of spec.batches) {
      await receiveSupplyBatch(session, {
        warehouseId,
        productId: created.id,
        batchLotNumber: bat.lot,
        uomName: spec.baseUom,
        enteredQty: bat.qty,
        expiryDate: bat.daysLeft !== null ? daysFromTodayYmd(bat.daysLeft) : null,
        printedMrpPrice: spec.mrp,
        purchaseUnitCost: spec.cost,
        landedUnitCost: spec.cost,
        clearanceRate: bat.clearance ?? "",
        shortExpiryDecision: bat.shortDecision ?? "NORMAL",
        intakeMode: "OPENING_STOCK",
      }, META);
    }
  }

  console.log(`SEEDED_STOREFRONT_PRODUCTS count=${createdCount} tenant=${tenant.slug}`);
  await closeDatabaseConnection();
}

void runSeed().catch(async (err) => {
  console.error("[Seed Storefront Products Error]", err);
  await closeDatabaseConnection();
  process.exit(1);
});
