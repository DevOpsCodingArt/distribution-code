import type { buyerTierEnum, customerChannelTypeEnum } from "@/db/schema/00-enums";

export type BuyerTier = (typeof buyerTierEnum.enumValues)[number];
export type CustomerChannelType = (typeof customerChannelTypeEnum.enumValues)[number];

export type B2bBuyerTier =
  | "BUSINESS_RETAILER"
  | "WHOLESALER"
  | "SUB_DISTRIBUTOR"
  | "INSTITUTIONAL";

export type B2cBuyerTier = "END_USER_MRP" | "VIP_MEMBER";

export class DirectoryDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "DirectoryDomainError";
    this.code = code;
    this.status = status;
  }
}

export interface AuditMetaInput {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export interface TradeAccountDto {
  id: string;
  customerCode: string;
  shopOrBuyerName: string;
  ownerContactName: string | null;
  phone: string;
  whatsappPhone: string | null;
  buyerTier: B2bBuyerTier;
  channelType: CustomerChannelType;
  taxRegistrationNo: string | null;
  isTaxFiler: boolean;
  address: string | null;
  assignedRouteBeatId: string | null;
  routeBeatLabel: string | null;
  visitSequenceOrder: number;
  allowCreditBilling: boolean;
  allowChequePayment: boolean;
  creditLimitAmount: string;
  creditAgingLimitDays: number;
  maxOpenUnpaidBills: number;
  currentOutstandingBalance: string;
  hasChequeBounceLock: boolean;
  maxAnnualDamageReturnPct: string;
  shopPhotoUrl: string | null;
  documentPhotoUrl: string | null;
  isVerifiedActive: boolean;
  hasPortalLogin: boolean;
  portalUserId: string | null;
  portalEmail: string | null;
  portalAvatarUrl: string | null;
  createdAt: string;
}

export interface RouteBeatDto {
  id: string;
  branchId: string;
  branchName: string;
  beatCode: string;
  beatName: string;
  cityOrZone: string;
  territoryName: string | null;
  scheduledDayOfWeek: string | null;
  assignedOrderTakerUserId: string | null;
  assignedOrderTakerName: string | null;
  assignedDriverUserId: string | null;
  assignedDriverName: string | null;
  linkedAccountsCount: number;
  isActive: boolean;
}

export interface DirectoryPickerOptionsDto {
  branches: Array<{ id: string; branchCode: string; branchName: string }>;
  orderTakers: Array<{ id: string; fullName: string; employeeCode: string | null }>;
  drivers: Array<{ id: string; fullName: string; employeeCode: string | null }>;
}

export interface TradeDirectoryPayload {
  accounts: TradeAccountDto[];
  beats: RouteBeatDto[];
  pickers: DirectoryPickerOptionsDto;
}

export interface DirectConsumerDto {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  whatsappPhone: string | null;
  buyerTier: B2cBuyerTier;
  address: string | null;
  taxRegistrationNo: string | null;
  isTaxFiler: boolean;
  allowCreditBilling: boolean;
  allowChequePayment: boolean;
  creditLimitAmount: string;
  creditAgingLimitDays: number;
  maxOpenUnpaidBills: number;
  currentOutstandingBalance: string;
  hasChequeBounceLock: boolean;
  maxAnnualDamageReturnPct: string;
  loyaltyPointsBalance: number;
  photoUrl: string | null;
  documentPhotoUrl: string | null;
  isVerifiedActive: boolean;
  hasPortalLogin: boolean;
  portalUserId: string | null;
  portalEmail: string | null;
  portalAvatarUrl: string | null;
  createdAt: string;
}

export interface ConsumersDirectoryPayload {
  consumers: DirectConsumerDto[];
  defaultBranchId: string | null;
}
