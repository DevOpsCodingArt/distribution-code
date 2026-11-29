import type { BuyerTier, CreditGateStatus, EpodStatus, OrderFulfillmentStatus } from "@/lib/company/sales/sales-types";

export type PortalUomLevel =
  | "PIECE"
  | "DOZEN"
  | "INNER_BOX"
  | "MASTER_CARTON"
  | "PALLET"
  | "KG"
  | "LITER"
  | "METER";

export type PortalPaymentMode = "KHATA_CREDIT" | "COD";

export type PortalClaimCategory =
  | "TRANSIT_DAMAGE_LEAKAGE"
  | "SHORT_DELIVERY"
  | "WRONG_SKU_OR_BATCH"
  | "EXPIRED_OR_NEAR_EXPIRY"
  | "MANUFACTURING_DEFECT"
  | "PRODUCT_RECALL"
  | "POS_COUNTER_EXCHANGE"
  | "RATE_OR_SCHEME_OMISSION";

export class PortalDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface PortalAuditMeta {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export interface PortalUomOptionDto {
  uomLevel: PortalUomLevel;
  conversionToBaseQty: string;
  unitPrice: string;
}

/**
 * Privacy-safe product DTO (`AGENTS.md §4.5`):
 * NEVER exposes landed cost, floor price, or wholesale/retailer tiers to B2C buyers.
 */
export interface PortalCatalogProductDto {
  id: string;
  skuCode: string;
  productName: string;
  brandName: string | null;
  categoryName: string | null;
  imageUrl: string | null;
  baseUom: PortalUomLevel;
  saleableBaseQty: string;
  inStock: boolean;
  unitPrice: string;
  mrpPrice: string;
  hasSpecialRate: boolean;
  uomOptions: PortalUomOptionDto[];
}

export interface PortalCustomerSummaryDto {
  id: string;
  customerCode: string;
  shopOrBuyerName: string;
  ownerContactName: string | null;
  phone: string;
  whatsappPhone: string | null;
  address: string | null;
  buyerTier: BuyerTier;
  isB2b: boolean;
  allowCreditBilling: boolean;
  creditLimitAmount: string;
  currentOutstandingBalance: string;
  availableCreditAmount: string;
  hasChequeBounceLock: boolean;
}

export interface PortalCatalogPayload {
  customer: PortalCustomerSummaryDto;
  categories: string[];
  products: PortalCatalogProductDto[];
  cartItemCount: number;
}

export interface PortalCartItemDto {
  id: string;
  productId: string;
  skuCode: string;
  productName: string;
  imageUrl: string | null;
  uomLevel: PortalUomLevel;
  qty: string;
  conversionToBaseQty: string;
  orderedBaseQty: string;
  unitPrice: string;
  lineTotal: string;
  availableBaseQty: string;
  inStock: boolean;
  uomOptions: PortalUomOptionDto[];
}

export interface PortalCartPayload {
  customer: PortalCustomerSummaryDto;
  items: PortalCartItemDto[];
  subtotalAmount: string;
  netPayableAmount: string;
  itemCount: number;
  canUseKhataCredit: boolean;
  willTriggerCreditHold: boolean;
  creditHoldReason: string | null;
}

export interface PortalOrderLineDto {
  id: string;
  productId: string;
  skuCode: string;
  productName: string;
  orderedUom: PortalUomLevel;
  orderedQty: string;
  unitPrice: string;
  lineNetTotal: string;
}

export interface PortalOrderRowDto {
  id: string;
  orderNumber: string;
  createdAt: string;
  fulfillmentStatus: OrderFulfillmentStatus;
  creditGateStatus: CreditGateStatus;
  netPayableAmount: string;
  warehouseName: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  epodStatus: EpodStatus | null;
  deliveryOtpCode: string | null;
  balanceDueOnKhata: string | null;
  deliveredAt: string | null;
  lines: PortalOrderLineDto[];
}

export interface PortalOrdersPayload {
  customer: PortalCustomerSummaryDto;
  orders: PortalOrderRowDto[];
}

export interface PortalPdcRowDto {
  id: string;
  chequeNumber: string;
  bankName: string;
  chequeAmount: string;
  chequeMaturityDate: string;
  status: string;
  bounceReason: string | null;
}

export interface PortalStatementEntryDto {
  id: string;
  entryDate: string;
  entryType: "INVOICE" | "PAYMENT" | "CLAIM_CREDIT";
  referenceNumber: string;
  description: string;
  debitAmount: string;
  creditAmount: string;
  runningBalance: string;
}

export interface PortalKhataPayload {
  customer: PortalCustomerSummaryDto;
  creditUtilizationPct: number;
  openInvoicesCount: number;
  overdueInvoicesCount: number;
  pendingPdcTotal: string;
  unpaidInvoices: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    netPayableAmount: string;
    balanceDueOnKhata: string;
    daysOld: number;
    isOverdue: boolean;
  }>;
  pdcCheques: PortalPdcRowDto[];
  statement: PortalStatementEntryDto[];
}

export interface PortalClaimRowDto {
  id: string;
  rmaNumber: string;
  claimCategory: PortalClaimCategory;
  status: string;
  settlementMethod: string;
  originalInvoiceNumber: string | null;
  totalClaimedGrossAmount: string;
  approvedNetCreditAmount: string;
  generatedCreditNoteNumber: string | null;
  rejectionOrInspectionNotes: string | null;
  createdAt: string;
  settledAt: string | null;
  lines: Array<{
    id: string;
    productName: string;
    skuCode: string;
    batchLotNumber: string;
    claimedBaseQty: string;
    approvedBaseQty: string;
    lineApprovedRefundAmount: string;
    inspectionDisposition: string;
    photoKeys: string[];
  }>;
}

export interface PortalClaimableInvoiceLineDto {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  productId: string;
  skuCode: string;
  productName: string;
  batchId: string;
  batchLotNumber: string;
  orderedBaseQty: string;
  effectiveUnitPrice: string;
}

export interface PortalClaimsPayload {
  customer: PortalCustomerSummaryDto;
  claims: PortalClaimRowDto[];
  eligibleLines: PortalClaimableInvoiceLineDto[];
}

export interface PortalAccountPayload {
  customer: PortalCustomerSummaryDto;
  email: string | null;
  assignedOrderTaker: {
    fullName: string;
    phone: string;
    beatName: string;
    scheduledDay: string | null;
  } | null;
  activeStore: {
    tenantId: string;
    tenantSlug: string;
    tradeName: string;
    displayBrandName: string;
    qrStoreInviteCode: string;
  };
  connectedStores: Array<{
    tenantId: string;
    tenantSlug: string;
    tradeName: string;
    roleType: string;
    isActive: boolean;
  }>;
}
