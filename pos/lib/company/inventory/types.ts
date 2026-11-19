import type {
  buyerTierEnum,
  companyDepotModeEnum,
  companyDepotMovementTypeEnum,
  grnOwnershipModeEnum,
  grnStatusEnum,
  industryPresetEnum,
  landedCostMethodEnum,
  purchaseOrderStatusEnum,
  serialStatusEnum,
  stockBucketEnum,
  stockOwnershipTypeEnum,
  uomLevelEnum,
  warehouseTypeEnum,
} from "@/db/schema/00-enums";

export type UomLevel = (typeof uomLevelEnum.enumValues)[number];
export type BuyerTier = (typeof buyerTierEnum.enumValues)[number];
export type WarehouseType = (typeof warehouseTypeEnum.enumValues)[number];
export type StockOwnershipType = (typeof stockOwnershipTypeEnum.enumValues)[number];
export type StockBucket = (typeof stockBucketEnum.enumValues)[number];
export type SerialStatus = (typeof serialStatusEnum.enumValues)[number];
export type PurchaseOrderStatus = (typeof purchaseOrderStatusEnum.enumValues)[number];
export type GrnOwnershipMode = (typeof grnOwnershipModeEnum.enumValues)[number];
export type GrnStatus = (typeof grnStatusEnum.enumValues)[number];
export type LandedCostMethod = (typeof landedCostMethodEnum.enumValues)[number];
export type CompanyDepotMode = (typeof companyDepotModeEnum.enumValues)[number];
export type CompanyDepotMovementType = (typeof companyDepotMovementTypeEnum.enumValues)[number];
export type IndustryPreset = (typeof industryPresetEnum.enumValues)[number];

export class InventoryDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "InventoryDomainError";
    this.code = code;
    this.status = status;
  }
}

export interface AuditMetaInput {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export interface ProductUomDto {
  id: string;
  productId: string;
  uomName: UomLevel;
  conversionToBaseQty: string;
  barcodeEanUpc: string | null;
  isDefaultPurchaseUom: boolean;
  isDefaultWholesaleUom: boolean;
  isDefaultRetailPosUom: boolean;
  isBaseUomLocked: boolean;
}

export interface ProductVariantDto {
  id: string;
  productId: string;
  variantSkuCode: string;
  sizeLabel: string | null;
  colorLabel: string | null;
  styleLabel: string | null;
  barcodeEanUpc: string | null;
  isActive: boolean;
}

export interface ProductBundleItemDto {
  id: string;
  parentBundleProductId: string;
  componentProductId: string;
  componentSkuCode: string;
  componentName: string;
  componentBaseQty: string;
}

export interface PriceTierRuleDto {
  id: string;
  productId: string;
  buyerTier: BuyerTier;
  uomName: UomLevel;
  minSlabBaseQty: string;
  standardTierUnitPrice: string;
  minSellingFloorPrice: string | null;
  cashPaymentDiscountPct: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface CustomerSpecialRateDto {
  id: string;
  customerId: string;
  customerName: string;
  customerCode: string;
  productId: string;
  agreedNetUnitPrice: string;
  minFloorPriceOverride: string | null;
  fixedTradeDiscountPct: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface ProductDto {
  id: string;
  skuCode: string;
  productName: string;
  productNameUrdu: string | null;
  categoryName: string | null;
  brandDivisionId: string | null;
  brandDivisionName: string | null;
  baseUom: UomLevel;
  trackBatchAndExpiry: boolean;
  trackSerialImei: boolean;
  hasMatrixVariants: boolean;
  isComboKitBundle: boolean;
  isReturnableEmptyAsset: boolean;
  linkedReturnableEmptyProductId: string | null;
  returnableEmptyRatioPerBaseUnit: string | null;
  warrantyMonths: number;
  minRemainingShelfLifeDaysAtGrn: number;
  abcVelocityClass: string;
  isMustSellFocusSku: boolean;
  defaultTaxRatePct: string;
  hsnOrTaxCode: string | null;
  unitWeightKg: string | null;
  imageUrl: string | null;
  isActive: boolean;
  saleableBaseQty: string;
  formattedStockBreakdown: string;
  latestMrpPrice: string | null;
  latestRetailerPrice: string | null;
  latestWholesalePrice: string | null;
  latestLandedCost: string | null;
  primaryBarcode: string | null;
  uoms: ProductUomDto[];
}

export interface BarcodeMatchDto {
  source: "UOM" | "VARIANT" | "SKU" | "BATCH";
  matchedCode: string;
  productId: string;
  skuCode: string;
  productName: string;
  uomName: UomLevel;
  conversionToBaseQty: string;
  variantLabel: string | null;
  batchLotNumber: string | null;
  expiryDate: string | null;
  printedMrpPrice: string | null;
}

export interface WarehouseBinDto {
  id: string;
  warehouseId: string;
  binCode: string;
  zoneCode: string;
  aisleCode: string | null;
  rackCode: string | null;
  shelfLevel: string | null;
  pickingSequenceOrder: string;
  isQuarantineBin: boolean;
}

export interface WarehouseDto {
  id: string;
  branchId: string;
  branchName: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  assignedVehicleUserId: string | null;
  assignedDriverName: string | null;
  vehiclePlateNumber: string | null;
  maxCapacityWeightKg: string | null;
  isActive: boolean;
  binCount: number;
  bins: WarehouseBinDto[];
}

export interface StockBalanceRowDto {
  id: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  binId: string | null;
  binCode: string | null;
  productId: string;
  skuCode: string;
  productName: string;
  productNameUrdu: string | null;
  categoryName: string | null;
  brandDivisionId: string | null;
  brandDivisionName: string | null;
  imageUrl: string | null;
  isMustSellFocusSku: boolean;
  batchId: string;
  batchLotNumber: string;
  expiryDate: string | null;
  printedMrpPrice: string;
  isExpiredBlocked: boolean;
  isRecalledByPrincipal: boolean;
  ownershipType: StockOwnershipType;
  ownerSupplierId: string | null;
  ownerSupplierName: string | null;
  stockBucket: StockBucket;
  quantityInBaseUom: string;
  activeReservedBaseQty: string;
  freeAvailableBaseQty: string;
  formattedBreakdown: string;
  landedUnitCost: string | null;
  stockValueRs: string | null;
  updatedAt: string;
}

export interface BucketSummaryDto {
  bucket: StockBucket;
  totalBaseQty: string;
  rowCount: number;
  totalValueRs: string | null;
}

export interface InitialStockTabPayload {
  permissions: {
    canViewCost: boolean;
    canViewFloor: boolean;
    canViewWholesale: boolean;
    canManageCatalog: boolean;
    canManageDepot: boolean;
    canApproveCycleCount: boolean;
  };
  industryPreset: IndustryPreset;
  strictFefoEnabled: boolean;
  kpis: {
    activeSkusCount: number;
    lowStockSkusCount: number;
    nearExpiryBatchesCount: number;
    quarantineOrDamagedRowsCount: number;
    pendingGrnCount: number;
    totalSaleableValueRs: string | null;
    distributorOwnValueRs: string | null;
    companyDepotBaseQty: string;
  };
  bucketSummary: BucketSummaryDto[];
  balances: StockBalanceRowDto[];
  warehouses: WarehouseDto[];
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  categories: string[];
  productPickers: Array<{
    id: string;
    skuCode: string;
    productName: string;
    productNameUrdu: string | null;
    categoryName: string | null;
    brandDivisionId: string | null;
    baseUom: UomLevel;
    trackBatchAndExpiry: boolean;
    trackSerialImei: boolean;
    isMustSellFocusSku: boolean;
    imageUrl: string | null;
    uoms: Array<{ uomName: UomLevel; conversionToBaseQty: string }>;
  }>;
  suppliersPicker: Array<{ id: string; supplierCode: string; supplierName: string }>;
}

export interface CatalogTabPayload {
  products: ProductDto[];
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  returnableEmpties: Array<{ id: string; skuCode: string; productName: string }>;
  priceTierRules: PriceTierRuleDto[];
  specialRates: CustomerSpecialRateDto[];
  variants: ProductVariantDto[];
  bundleItems: ProductBundleItemDto[];
  customersPicker: Array<{ id: string; customerCode: string; shopOrBuyerName: string; buyerTier: BuyerTier }>;
}
