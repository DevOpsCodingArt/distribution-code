import type {
  buyerTierEnum,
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
export type ExpiryTier = "NONE" | "LONG" | "SHORT" | "EXPIRED";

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

export interface StorefrontUomDto {
  id: string;
  uomName: UomLevel;
  conversionToBaseQty: string;
  barcodeEanUpc: string | null;
  isBaseLocked: boolean;
}

export interface StorefrontPriceRuleDto {
  id: string;
  buyerTier: BuyerTier;
  uomName: UomLevel;
  minSlabBaseQty: string;
  standardTierUnitPrice: string;
  minSellingFloorPrice: string | null;
  isActive: boolean;
}

export interface StorefrontBatchDto {
  batchId: string;
  stockBalanceId: string;
  productId: string;
  batchLotNumber: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  binCode: string | null;
  expiryDate: string | null;
  daysUntilExpiry: number | null;
  expiryTier: ExpiryTier;
  ownershipType: StockOwnershipType;
  ownerSupplierName: string | null;
  stockBucket: StockBucket;
  quantityInBaseUom: string;
  freeAvailableBaseQty: string;
  reservedBaseQty: string;
  formattedQty: string;
  printedMrpPrice: string;
  clearanceRate: string | null;
  landedUnitCost: string | null;
  stockValueRs: string | null;
  isExpiredBlocked: boolean;
}

export interface StorefrontProductDto {
  id: string;
  skuCode: string;
  productName: string;
  categoryName: string | null;
  brandDivisionId: string | null;
  brandDivisionName: string | null;
  baseUom: UomLevel;
  primaryBarcode: string | null;
  imageUrl: string | null;
  trackBatchAndExpiry: boolean;
  minShelfLifePolicyDays: number;
  trackSerialImei: boolean;
  isActive: boolean;
  retailMrpPrice: string | null;
  wholesalePrice: string | null;
  landedCost: string | null;
  clearancePrice: string | null;
  totalSaleableQty: string;
  formattedStock: string;
  shortExpiryCount: number;
  expiredCount: number;
  activeBatchCount: number;
  earliestDaysUntilExpiry: number | null;
  uoms: StorefrontUomDto[];
  priceRules: StorefrontPriceRuleDto[];
  batches: StorefrontBatchDto[];
}

export interface StorefrontWarehouseDto {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  bins: Array<{ id: string; binCode: string; zoneCode: string }>;
}

export interface StorefrontPayloadDto {
  permissions: {
    canManage: boolean;
    canViewCost: boolean;
    canViewFloor: boolean;
    canViewWholesale: boolean;
  };
  kpis: {
    activeSkus: number;
    totalUnitsInStock: string;
    shortExpiryLots: number;
    outOfStockSkus: number;
    inventoryValueRs: string | null;
    categoriesCount: number;
  };
  products: StorefrontProductDto[];
  warehouses: StorefrontWarehouseDto[];
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  categories: string[];
  suppliers: Array<{ id: string; supplierCode: string; supplierName: string }>;
}
