export type DashboardRange = "TODAY" | "7D" | "30D" | "MTD";

export interface DashboardPermissionsDto {
  canViewCost: boolean;
  canViewFinance: boolean;
  canViewKhata: boolean;
  canApprove: boolean;
  canManageFleet: boolean;
  canViewAudit: boolean;
}

export interface DashboardKpisDto {
  periodSalesRs: string;
  prevPeriodSalesRs: string;
  salesDeltaPct: number | null;
  periodInvoiceCount: number;
  periodDiscountRs: string;
  estimatedMarginPct: number | null;
  estimatedCogsRs: string | null;
  cashInSafeRs: string | null;
  bankBalanceRs: string | null;
  todayCashInRs: string | null;
  todayCashOutRs: string | null;
  totalReceivablesRs: string | null;
  overdueReceivablesRs: string | null;
  overdueCustomersCount: number | null;
  bounceLockedCount: number | null;
  saleableStockValueRs: string | null;
  activeSkusCount: number;
  outOfStockSkusCount: number;
  shortExpiryLotsCount: number;
  expiredBlockedLotsCount: number;
  openOrdersCount: number;
  activeSoftLocksCount: number;
  inTransitLoadSheetsCount: number;
  pendingApprovalsCount: number;
  heldOrdersCount: number;
  pendingFieldCashCount: number;
  pendingFieldCashRs: string | null;
  fillRatePct: number;
}

export interface DashboardTrendPointDto {
  dayIso: string;
  label: string;
  salesRs: string;
  collectedRs: string;
  invoicesCount: number;
}

export interface DashboardMixSliceDto {
  key: string;
  label: string;
  ordersCount: number;
  amountRs: string;
  sharePct: number;
}

export interface DashboardOverduePartyDto {
  id: string;
  customerCode: string;
  shopOrBuyerName: string;
  buyerTier: string;
  outstandingRs: string;
  creditLimitRs: string;
  utilizationPct: number;
  overdueBillsCount: number;
  hasChequeBounceLock: boolean;
}

export interface DashboardExpiryWatchDto {
  batchId: string;
  productId: string;
  skuCode: string;
  productName: string;
  batchLotNumber: string;
  expiryDate: string;
  daysLeft: number;
  availableBaseQty: string;
  baseUom: string;
  atRiskValueRs: string | null;
}

export interface DashboardPendingApprovalDto {
  id: string;
  kind: "MAKER_CHECKER" | "CREDIT_HOLD";
  title: string;
  subtitle: string;
  amountRs: string | null;
  createdAt: string;
}

export interface DashboardTopSkuDto {
  productId: string;
  skuCode: string;
  productName: string;
  unitsSold: string;
  baseUom: string;
  revenueRs: string;
}

export interface DashboardBeatLeaderDto {
  beatId: string;
  beatCode: string;
  beatName: string;
  salesmanName: string;
  ordersCount: number;
  revenueRs: string;
}

export interface DashboardOpsPulseDto {
  inTransitSheets: Array<{
    id: string;
    loadSheetNumber: string;
    driverName: string;
    vehiclePlateNumber: string | null;
    totalInvoicesCount: number;
    dispatchDate: string;
  }>;
  openCustomerClaimsCount: number;
  openCustomerClaimsRs: string;
  openSupplierClaimsCount: number;
  openSupplierClaimsRs: string | null;
  recentAudits: Array<{
    id: string;
    actorName: string;
    moduleName: string;
    actionType: string;
    entityTable: string;
    createdAt: string;
  }>;
}

export interface ExecutiveDashboardPayload {
  range: DashboardRange;
  rangeStartIso: string;
  todayIso: string;
  permissions: DashboardPermissionsDto;
  kpis: DashboardKpisDto;
  trend: DashboardTrendPointDto[];
  channels: DashboardMixSliceDto[];
  buyerTiers: DashboardMixSliceDto[];
  overdueParties: DashboardOverduePartyDto[];
  pdcMaturing7dCount: number;
  pdcMaturing7dRs: string | null;
  expiryRadar: DashboardExpiryWatchDto[];
  outOfStockSkus: Array<{ id: string; skuCode: string; productName: string; baseUom: string }>;
  pendingApprovals: DashboardPendingApprovalDto[];
  topSkus: DashboardTopSkuDto[];
  beatLeaders: DashboardBeatLeaderDto[];
  opsPulse: DashboardOpsPulseDto;
}
