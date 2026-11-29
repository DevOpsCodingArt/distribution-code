import type {
  buyerTierEnum,
  creditGateStatusEnum,
  epodStatusEnum,
  orderChannelEnum,
  orderFulfillmentStatusEnum,
  softLockStatusEnum,
  uomLevelEnum,
  warehouseTypeEnum,
} from "@/db/schema/00-enums";

export type BuyerTier = (typeof buyerTierEnum.enumValues)[number];
export type OrderChannel = (typeof orderChannelEnum.enumValues)[number];
export type CreditGateStatus = (typeof creditGateStatusEnum.enumValues)[number];
export type OrderFulfillmentStatus = (typeof orderFulfillmentStatusEnum.enumValues)[number];
export type EpodStatus = (typeof epodStatusEnum.enumValues)[number];
export type SoftLockStatus = (typeof softLockStatusEnum.enumValues)[number];
export type UomLevel = (typeof uomLevelEnum.enumValues)[number];
export type WarehouseType = (typeof warehouseTypeEnum.enumValues)[number];

export class SalesDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "SalesDomainError";
    this.code = code;
    this.status = status;
  }
}

export interface SalesAuditMeta {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export interface SalesPermissionsDto {
  canDeskBill: boolean;
  canApplyDiscount: boolean;
  canPrintDocs: boolean;
  canBookOrder: boolean;
  canDispatchFleet: boolean;
  canManageAllFleet: boolean;
  canApproveCreditHold: boolean;
  canPreemptSoftLock: boolean;
  canOverrideFloor: boolean;
  canTransferStock: boolean;
  canViewWholesale: boolean;
  canViewFloor: boolean;
  canCollectKhata: boolean;
  isDriverOnly: boolean;
  lockedVanWarehouseId: string | null;
}

export interface SalesWarehouseDto {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  vehiclePlateNumber: string | null;
  assignedVehicleUserId: string | null;
  assignedDriverName: string | null;
}

export interface ActiveShiftDto {
  id: string;
  shiftNumber: string;
  warehouseStoreId: string;
  warehouseName: string;
  openingFloatCash: string;
  systemExpectedCash: string;
  openedAt: string;
}

export interface ShopCardDto {
  id: string;
  customerCode: string;
  shopOrBuyerName: string;
  ownerContactName: string | null;
  phone: string;
  whatsappPhone: string | null;
  address: string | null;
  channelType: string;
  shopPhotoUrl: string | null;
  lastOrderDate: string | null;
  buyerTier: BuyerTier;
  beatId: string | null;
  beatName: string | null;
  allowCreditBilling: boolean;
  creditLimitAmount: string;
  creditAgingLimitDays: number;
  maxOpenUnpaidBills: number;
  currentOutstandingBalance: string;
  availableCreditRs: string;
  openUnpaidBillsCount: number;
  overdueBillsCount: number;
  hasChequeBounceLock: boolean;
  isAssignedToMe: boolean;
}

export interface SalesProductUomDto {
  uomName: UomLevel;
  conversionToBaseQty: string;
  barcodeEanUpc: string | null;
}

export interface SalesCatalogProductDto {
  id: string;
  skuCode: string;
  productName: string;
  categoryName: string | null;
  brandName: string | null;
  primaryBarcode: string | null;
  imageUrl: string | null;
  baseUom: UomLevel;
  uoms: SalesProductUomDto[];
  mrpPrice: string;
  tierUnitPrice: string;
  floorPrice: string | null;
  clearancePrice: string | null;
  shortExpiryDaysLeft: number | null;
  readyBaseQty: string;
  lockedBaseQty: string;
  inTransitBaseQty: string;
}

export interface ShopInvoiceRowDto {
  id: string;
  salesOrderId: string;
  invoiceNumber: string;
  invoiceDate: string;
  netPayableAmount: string;
  cashPaidAmount: string;
  cardOrQrPaidAmount: string;
  balanceDueOnKhata: string;
  creditNoteAdjustedAmount?: string;
  epodStatus: EpodStatus;
  deliveryOtpCode?: string | null;
  dispatchLoadSheetId: string | null;
}

export interface SalesOrderRowDto {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerCode: string;
  warehouseId: string;
  warehouseName: string;
  orderChannel: OrderChannel;
  appliedBuyerTier: BuyerTier;
  creditGateStatus: CreditGateStatus;
  fulfillmentStatus: OrderFulfillmentStatus;
  netPayableAmount: string;
  bookedByName: string;
  lineCount: number;
  totalReservedBaseQty: string;
  earliestLockExpiresAt: string | null;
  isLockExpired: boolean;
  createdAt: string;
  linesSummary: string;
}

export interface LoadSheetStopItemDto {
  productId: string;
  productName: string;
  baseUom: UomLevel;
  orderedBaseQty: string;
}

export interface LoadSheetStopDto {
  invoiceId: string;
  salesOrderId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  netPayableAmount: string;
  balanceDueOnKhata: string;
  creditNoteAdjustedAmount?: string;
  epodStatus: EpodStatus;
  deliveredAt: string | null;
  items?: LoadSheetStopItemDto[];
}

export interface LoadSheetRowDto {
  id: string;
  loadSheetNumber: string;
  warehouseId: string;
  warehouseName: string;
  routeBeatId: string | null;
  beatName: string | null;
  driverUserId: string;
  driverName: string;
  vehiclePlateNumber: string | null;
  dispatchDate: string;
  totalInvoicesCount: number;
  totalCodDueRs: string;
  isDispatchedFromGate: boolean;
  isEodSettled: boolean;
  stops: LoadSheetStopDto[];
}

export interface SalesWorkspacePayload {
  permissions: SalesPermissionsDto;
  workflowRules: {
    strictFefoEnabled: boolean;
    allowNegativeStockBilling: boolean;
    softLockExpiryMinutes: number;
    creditLimitHardBlock: boolean;
  };
  kpis: {
    todayCounterBillsCount: number;
    todayCounterSalesRs: string;
    readyToDispatchOrdersCount: number;
    activeSoftLockUnits: string;
    inTransitLoadSheetsCount: number;
    pendingEpodStopsCount: number;
    pendingEpodCodRs: string;
  };
  activeShift: ActiveShiftDto | null;
  warehouses: SalesWarehouseDto[];
  beats: Array<{ id: string; beatCode: string; beatName: string }>;
  drivers: Array<{ id: string; fullName: string }>;
  shops: ShopCardDto[];
  orders: SalesOrderRowDto[];
  loadSheets: LoadSheetRowDto[];
}

export interface ShopWorkspacePayload {
  isWalkIn: boolean;
  shop: ShopCardDto | null;
  selectedWarehouseId: string;
  products: SalesCatalogProductDto[];
  shopOrders: SalesOrderRowDto[];
  shopInvoices: ShopInvoiceRowDto[];
}
