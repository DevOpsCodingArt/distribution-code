import type { approvalStatusEnum, makerCheckerActionTypeEnum } from "@/db/schema/00-enums";
import type { TenantWorkflowRulesConfig } from "@/db/schema/01-tenant-and-network";
import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";

export type MakerCheckerActionType = (typeof makerCheckerActionTypeEnum.enumValues)[number];
export type ApprovalStatus = (typeof approvalStatusEnum.enumValues)[number];

export const COMPANY_STAFF_ROLES = [
  "OWNER_CEO",
  "OPERATIONS_MANAGER",
  "BILLING_OPERATOR_POS",
  "PROCUREMENT_OFFICER",
  "WAREHOUSE_MANAGER",
  "ORDER_TAKER_SFA",
  "VAN_SALESMAN",
  "DELIVERY_DRIVER",
  "CLAIMS_INSPECTOR",
  "FINANCE_CASHIER",
] as const;

export type CompanyStaffRole = (typeof COMPANY_STAFF_ROLES)[number];

export class AdminDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "AdminDomainError";
    this.code = code;
    this.status = status;
  }
}

export interface AdminAuditMeta {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export interface StaffMemberRowDto {
  membershipId: string;
  userId: string;
  fullName: string;
  phone: string;
  email: string | null;
  avatarUrl: string | null;
  roleType: PersonaRoleType;
  employeeCode: string | null;
  branchId: string | null;
  branchName: string | null;
  brandDivisionId: string | null;
  divisionName: string | null;
  permissionGroupId: string | null;
  permissionGroupName: string | null;
  overrideCount: number;
  hasManagerPin: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  joinedAt: string;
}

export interface BeatAssignmentDto {
  id: string;
  beatCode: string;
  beatName: string;
  cityOrZone: string;
  scheduledDayOfWeek: string | null;
  assignedOrderTakerUserId: string | null;
  assignedDriverUserId: string | null;
}

export interface VehicleAssignmentDto {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  vehiclePlateNumber: string | null;
  assignedVehicleUserId: string | null;
}

export interface StaffWorkspacePayload {
  permissions: { canManageRbac: boolean };
  kpis: {
    activeTeamCount: number;
    inactiveTeamCount: number;
    fieldForceCount: number;
    officeCounterCount: number;
    unassignedFieldSlotsCount: number;
    assignmentsCount?: number;
  };
  members: StaffMemberRowDto[];
  branches: Array<{ id: string; branchCode: string; branchName: string; city: string }>;
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  permissionGroups: Array<{ id: string; groupName: string }>;
  beats: BeatAssignmentDto[];
  vehicles: VehicleAssignmentDto[];
}

export interface PermissionCatalogItemDto {
  id: string;
  slug: string;
  moduleName: string;
  actionName: string;
  description: string;
  isSensitiveFinancialOrCost: boolean;
}

export interface PermissionGroupDto {
  id: string;
  groupName: string;
  description: string | null;
  isSystemDefault: boolean;
  memberCount: number;
  permissionSlugs: string[];
  createdAt: string;
}

export interface RbacMemberDto {
  membershipId: string;
  userId: string;
  fullName: string;
  phone: string;
  avatarUrl?: string | null;
  branchName?: string | null;
  linkedCustomerName?: string | null;
  linkedCustomerCode?: string | null;
  buyerTier?: string | null;
  roleType: PersonaRoleType;
  permissionGroupId: string | null;
  permissionGroupName: string | null;
  isActive: boolean;
  baseSlugs: string[];
  overrides: Array<{ slug: string; isGranted: boolean; reason: string | null; updatedAt?: string | null }>;
  effectiveSlugs: string[];
}

export interface MakerCheckerApprovalDto {
  id: string;
  actionType: MakerCheckerActionType;
  referenceEntityTable: string;
  referenceEntityId: string;
  referenceLabel?: string | null;
  partyName?: string | null;
  requestedByUserId: string;
  requestedByName: string;
  approvedByName: string | null;
  requestedAmountOrRate: string | null;
  thresholdFloorOrLimit: string | null;
  requestReason: string;
  promiseToPayDate: string | null;
  approvalMethod: string;
  status: ApprovalStatus;
  resolvedAt: string | null;
  createdAt: string;
}

export interface RbacWorkspacePayload {
  currentUserId: string;
  currentUserRole: PersonaRoleType;
  currentUserPermissions?: string[];
  permissions: {
    canManageRbac: boolean;
    canApproveRequests: boolean;
  };
  kpis: {
    groupsCount: number;
    usersWithOverridesCount: number;
    pendingApprovalsCount: number;
    membersCount?: number;
    customersCount?: number;
  };
  catalog: PermissionCatalogItemDto[];
  groups: PermissionGroupDto[];
  members: RbacMemberDto[];
  customerMembers?: RbacMemberDto[];
  approvals: MakerCheckerApprovalDto[];
}

export type AuditRiskLevel = "HIGH" | "MEDIUM" | "INFO";

export interface AuditLogsQueryFilters {
  module?: string;
  actorId?: string;
  entityId?: string;
  risk?: "ALL" | "HIGH";
  range?: "TODAY" | "7D" | "30D" | "ALL";
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogRowDto {
  id: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string | null;
  moduleName: string;
  actionType: string;
  riskLevel: AuditRiskLevel;
  entityTable: string;
  entityId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  reason: string | null;
  ipAddress: string | null;
  deviceInfo: string | null;
  createdAt: string;
}

export interface ActiveSessionRowDto {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  roleType: string | null;
  deviceName: string | null;
  ipAddress: string | null;
  isRevoked: boolean;
  expiresAt: string;
  createdAt: string;
  isCurrentUser: boolean;
}

export interface AuditLogsWorkspacePayload {
  permissions: { canRevokeAnySession: boolean; canExportLogs: boolean };
  kpis: {
    totalEventsCount: number;
    sensitiveEventsCount: number;
    highRiskCount: number;
    activeSessionsCount: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalMatchedCount: number;
    totalPages: number;
  };
  modules: string[];
  actors: Array<{ id: string; fullName: string }>;
  logs: AuditLogRowDto[];
  sessions: ActiveSessionRowDto[];
}

export interface BranchRowDto {
  id: string;
  branchCode: string;
  branchName: string;
  city: string;
  address: string | null;
  phone: string | null;
  isHeadOffice: boolean;
  isActive: boolean;
}

export interface BrandDivisionRowDto {
  id: string;
  divisionCode: string;
  divisionName: string;
  description: string | null;
  isActive: boolean;
}

export interface SettingsWorkspacePayload {
  permissions: {
    canWhiteLabel: boolean;
    canManageAnnouncements: boolean;
  };
  profile: {
    userId: string;
    fullName: string;
    phone: string;
    email: string | null;
    preferredLocale: string;
    avatarUrl: string | null;
    roleType: PersonaRoleType;
    employeeCode: string | null;
  };
  mySessions: ActiveSessionRowDto[];
  company: {
    id: string;
    slug: string;
    legalName: string;
    tradeName: string;
    businessType: string;
    industryPreset: string;
    subscriptionPlan: string;
    taxRegistrationNumber: string | null;
    salesTaxNumber: string | null;
    partnerConnectionInviteCode: string;
    workflowRulesConfig: TenantWorkflowRulesConfig;
  } | null;
  brand: {
    displayBrandName: string;
    primaryLogoUrl: string | null;
    secondaryLogoUrl: string | null;
    themePrimaryHex: string;
    themeSecondaryHex: string;
    customDomain: string | null;
    qrStoreInviteCode: string;
    defaultLocale: string;
    enablePosCounter: boolean;
    enableOrderTakerSfa: boolean;
    enableB2bRetailerPortal: boolean;
    enableB2cEndUserPortal: boolean;
    enableCompanyDepotHub: boolean;
    receiptHeaderText: string | null;
    receiptFooterText: string | null;
    invoiceTermsText: string | null;
  } | null;
  branches: BranchRowDto[];
  divisions: BrandDivisionRowDto[];
}
