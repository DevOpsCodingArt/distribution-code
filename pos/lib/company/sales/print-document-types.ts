import type { UomLevel } from "./sales-types";

export interface PrintBrandHeaderDto {
  displayBrandName: string;
  primaryLogoUrl: string | null;
  secondaryLogoUrl: string | null;
  branchName: string;
  branchCity: string;
  branchAddress: string | null;
  branchPhone: string | null;
  taxRegistrationNumber: string | null;
  salesTaxNumber: string | null;
  receiptHeaderText: string | null;
  receiptFooterText: string | null;
  invoiceTermsText: string | null;
}

export interface PrintableOrderLineDto {
  id: string;
  productId: string;
  productName: string;
  skuCode: string;
  orderedUom: UomLevel;
  orderedQty: string;
  orderedBaseQty: string;
  standardUnitPrice: string;
  unitPrice: string;
  lineGrossTotal: string;
  lineDiscountAmount: string;
  lineNetTotal: string;
  batchLotNumber: string | null;
  expiryDate: string | null;
}

export interface PrintableOrderDocDto {
  kind: "ORDER_OR_INVOICE";
  brand: PrintBrandHeaderDto;
  orderId: string;
  orderNumber: string;
  invoiceNumber: string | null;
  documentDate: string;
  printedAtIso: string;
  fulfillmentStatus: string;
  creditGateStatus: string;
  orderChannel: string;
  warehouseName: string;
  bookedByName: string;
  driverName: string | null;
  vehiclePlateNumber: string | null;
  loadSheetNumber: string | null;
  customer: {
    code: string;
    name: string;
    ownerContactName: string | null;
    phone: string;
    whatsappPhone: string | null;
    taxRegistrationNo: string | null;
    beatName: string | null;
    address: string | null;
    buyerTier: string;
    currentKhataBalance: string;
    isWalkIn: boolean;
  };
  totals: {
    grossAmount: string;
    itemDiscountAmount: string;
    billDiscountAmount: string;
    discountAmount: string;
    taxAmount: string;
    netPayableAmount: string;
    previousRemainingAmount: string;
    grandTotalWithPrevious: string;
    cashPaidAmount: string;
    cardOrQrPaidAmount: string;
    balanceDueOnKhata: string;
  };
  lines: PrintableOrderLineDto[];
}

export interface PrintableLoadSheetDocDto {
  kind: "LOAD_SHEET";
  brand: PrintBrandHeaderDto;
  loadSheetId: string;
  loadSheetNumber: string;
  dispatchDate: string;
  printedAtIso: string;
  warehouseName: string;
  beatName: string | null;
  driverName: string;
  vehiclePlateNumber: string | null;
  isDispatchedFromGate: boolean;
  totalInvoicesCount: number;
  totalCodDueRs: string;
  stops: Array<{
    stopNumber: number;
    invoiceNumber: string;
    orderNumber: string;
    customerCode: string;
    customerName: string;
    phone: string;
    address: string | null;
    netPayableAmount: string;
    codDueRs: string;
    epodStatus: string;
  }>;
  pickingSummary: Array<{
    productName: string;
    skuCode: string;
    totalBaseQty: string;
    uomSummary: string;
  }>;
}

export type PrintableSalesDocDto = PrintableOrderDocDto | PrintableLoadSheetDocDto;
