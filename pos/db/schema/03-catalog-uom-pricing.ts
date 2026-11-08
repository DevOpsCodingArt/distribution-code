import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  date,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, brandDivisions } from "./01-tenant-and-network";
import { uomLevelEnum, buyerTierEnum } from "./00-enums";

// ============================================================================
// DOMAIN 2: PRODUCT CATALOG, MULTI-UOM CONVERSIONS & MULTI-TIER PRICING ENGINE
// (`FR-INV-01` to `FR-INV-04`, `FR-PRC-01` to `FR-PRC-04`, `EC-03`, `EC-06`)
// ============================================================================

/**
 * 3.1 PRODUCTS — Master SKU definition supporting FMCG/Pharma (Batch/Expiry/FEFO),
 * Electronics (IMEI/Serial/Warranty), Apparel (Variants), and Returnable Empties (`FR-AST-01`).
 */
export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    brandDivisionId: uuid("brand_division_id").references(
      () => brandDivisions.id,
      { onDelete: "set null" }
    ),
    skuCode: varchar("sku_code", { length: 80 }).notNull(),
    productName: varchar("product_name", { length: 255 }).notNull(),
    productNameUrdu: varchar("product_name_urdu", { length: 255 }),
    categoryName: varchar("category_name", { length: 120 }),
    baseUom: uomLevelEnum("base_uom").default("PIECE").notNull(),
    trackBatchAndExpiry: boolean("track_batch_and_expiry")
      .default(true)
      .notNull(),
    trackSerialImei: boolean("track_serial_imei").default(false).notNull(),
    hasMatrixVariants: boolean("has_matrix_variants").default(false).notNull(),
    isComboKitBundle: boolean("is_combo_kit_bundle").default(false).notNull(),
    isReturnableEmptyAsset: boolean("is_returnable_empty_asset")
      .default(false)
      .notNull(),
    linkedReturnableEmptyProductId: uuid("linked_returnable_empty_product_id"),
    returnableEmptyRatioPerBaseUnit: numeric(
      "returnable_empty_ratio_per_base_unit",
      { precision: 10, scale: 4 }
    ).default("0.0000"),
    warrantyMonths: integer("warranty_months").default(0).notNull(),
    minRemainingShelfLifeDaysAtGrn: integer(
      "min_remaining_shelf_life_days_at_grn"
    )
      .default(90)
      .notNull(),
    abcVelocityClass: varchar("abc_velocity_class", { length: 10 })
      .default("A")
      .notNull(),
    isMustSellFocusSku: boolean("is_must_sell_focus_sku")
      .default(false)
      .notNull(),
    defaultTaxRatePct: numeric("default_tax_rate_pct", {
      precision: 6,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    hsnOrTaxCode: varchar("hsn_or_tax_code", { length: 50 }),
    unitWeightKg: numeric("unit_weight_kg", { precision: 10, scale: 4 }).default(
      "0.0000"
    ),
    imageUrl: text("image_url"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_products_tenant").on(table.tenantId),
    index("idx_products_tenant_division").on(
      table.tenantId,
      table.brandDivisionId
    ),
    index("idx_products_tenant_category").on(
      table.tenantId,
      table.categoryName
    ),
    uniqueIndex("uq_products_tenant_sku").on(table.tenantId, table.skuCode),
  ]
);

/**
 * 3.2 PRODUCT_VARIANTS — Size × Color × Style Matrix for Apparel/Lifestyle (`FR-IND-03`).
 */
export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    variantSkuCode: varchar("variant_sku_code", { length: 100 }).notNull(),
    sizeLabel: varchar("size_label", { length: 50 }),
    colorLabel: varchar("color_label", { length: 50 }),
    styleLabel: varchar("style_label", { length: 50 }),
    barcodeEanUpc: varchar("barcode_ean_upc", { length: 100 }),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    index("idx_product_variants_tenant").on(table.tenantId),
    index("idx_product_variants_product").on(table.productId),
    uniqueIndex("uq_product_variant_sku").on(
      table.tenantId,
      table.variantSkuCode
    ),
  ]
);

/**
 * 3.3 PRODUCT_UOM_CONVERSIONS — Multi-Tier Packaging Hierarchy (`FR-INV-01` to `FR-INV-04`, `EC-06`).
 * E.g. `1 MASTER_CARTON = 288 PIECE`, `1 INNER_BOX = 24 PIECE`, with separate barcode per UOM.
 */
export const productUomConversions = pgTable(
  "product_uom_conversions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    uomName: uomLevelEnum("uom_name").notNull(),
    conversionToBaseQty: numeric("conversion_to_base_qty", {
      precision: 14,
      scale: 4,
    }).notNull(),
    barcodeEanUpc: varchar("barcode_ean_upc", { length: 100 }),
    isDefaultPurchaseUom: boolean("is_default_purchase_uom")
      .default(false)
      .notNull(),
    isDefaultWholesaleUom: boolean("is_default_wholesale_uom")
      .default(false)
      .notNull(),
    isDefaultRetailPosUom: boolean("is_default_retail_pos_uom")
      .default(false)
      .notNull(),
  },
  (table) => [
    index("idx_uom_conv_tenant").on(table.tenantId),
    index("idx_uom_conv_barcode").on(table.tenantId, table.barcodeEanUpc),
    uniqueIndex("uq_product_uom_level").on(
      table.tenantId,
      table.productId,
      table.uomName
    ),
  ]
);

/**
 * 3.4 PRICE_TIER_RULES — Dynamic Multi-Tier Pricing (`FR-PRC-01` to `FR-PRC-04`, Locked Decision #3):
 * - End User (`END_USER_MRP`): e.g. Rs. 100.00
 * - VIP Member (`VIP_MEMBER`): e.g. Rs. 95.00
 * - Business Retailer (`BUSINESS_RETAILER`): e.g. Rs. 85.00
 * - Wholesaler (`WHOLESALER`): e.g. Rs. 78.00
 * Includes `min_selling_floor_price` (e.g. Rs. 82.00) for Cashier / Order Taker bargaining guard
 * and `min_slab_base_qty` for Quantity/Packaging Slab Auto-Pricing (`EC-03`).
 */
export const priceTierRules = pgTable(
  "price_tier_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    buyerTier: buyerTierEnum("buyer_tier").notNull(),
    uomName: uomLevelEnum("uom_name").default("PIECE").notNull(),
    minSlabBaseQty: numeric("min_slab_base_qty", {
      precision: 14,
      scale: 4,
    })
      .default("1.0000")
      .notNull(),
    standardTierUnitPrice: numeric("standard_tier_unit_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    minSellingFloorPrice: numeric("min_selling_floor_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    cashPaymentDiscountPct: numeric("cash_payment_discount_pct", {
      precision: 6,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_price_tiers_tenant_product").on(
      table.tenantId,
      table.productId,
      table.buyerTier
    ),
    index("idx_price_tiers_slab_lookup").on(
      table.tenantId,
      table.productId,
      table.buyerTier,
      table.minSlabBaseQty
    ),
  ]
);

/**
 * 3.5 CUSTOMER_SPECIAL_RATES — Negotiated contract price overrides for Key Accounts (`FR-CUS-04`).
 */
export const customerSpecialRates = pgTable(
  "customer_special_rates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id").notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    agreedNetUnitPrice: numeric("agreed_net_unit_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    minFloorPriceOverride: numeric("min_floor_price_override", {
      precision: 14,
      scale: 2,
    }),
    fixedTradeDiscountPct: numeric("fixed_trade_discount_pct", {
      precision: 6,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    index("idx_cust_special_rates_tenant").on(table.tenantId),
    uniqueIndex("uq_cust_special_rate").on(
      table.tenantId,
      table.customerId,
      table.productId
    ),
  ]
);

/**
 * 3.6 PRODUCT_BUNDLE_ITEMS — Promotional Festival Packs / Combo Kits (`FR-INV-15` BOM Lite).
 */
export const productBundleItems = pgTable(
  "product_bundle_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    parentBundleProductId: uuid("parent_bundle_product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    componentProductId: uuid("component_product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    componentBaseQty: numeric("component_base_qty", {
      precision: 14,
      scale: 4,
    }).notNull(),
  },
  (table) => [
    index("idx_bundle_items_tenant").on(table.tenantId),
    index("idx_bundle_items_parent").on(table.parentBundleProductId),
  ]
);
