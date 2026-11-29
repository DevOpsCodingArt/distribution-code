import type { TenantPlanQuotas } from "@/db/schema/01-tenant-and-network";
import type { AnnouncementItemDto } from "@/lib/notifications/types";

export type SubscriptionPlanTier = "FREE_STARTER" | "PROFESSIONAL" | "ENTERPRISE";
export type TenantLifecycleStatus = "ACTIVE" | "TRIAL" | "SUSPENDED" | "ARCHIVED";

export class AdminDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface AdminAuditMeta {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export const PLAN_QUOTA_PRESETS: Record<
  SubscriptionPlanTier,
  { label: string; description: string; quotas: TenantPlanQuotas }
> = {
  FREE_STARTER: {
    label: "Free Starter",
    description: "Single-depot launch tier for pilot distributors.",
    quotas: { maxUsers: 25, maxBranches: 3, maxWarehouses: 5 },
  },
  PROFESSIONAL: {
    label: "Professional",
    description: "Multi-branch distribution with full B2B/B2C & van fleet.",
    quotas: { maxUsers: 100, maxBranches: 15, maxWarehouses: 30 },
  },
  ENTERPRISE: {
    label: "Enterprise",
    description: "Unlimited regional scale with principal depot hub.",
    quotas: { maxUsers: 1000, maxBranches: 100, maxWarehouses: 250 },
  },
};

export interface AdminOverviewPayload {
  kpis: {
    totalTenants: number;
    activeTenants: number;
    trialTenants: number;
    suspendedTenants: number;
    activeGlobalUsers: number;
    activeRefreshSessions: number;
    invoices30dCount: number;
    invoices30dGmvRs: string;
    syncPendingCount: number;
    syncFailedCount: number;
    dbLatencyMs: number;
  };
  planBreakdown: Array<{ plan: SubscriptionPlanTier; count: number }>;
  recentTenants: Array<{
    id: string;
    slug: string;
    tradeName: string;
    subscriptionPlan: SubscriptionPlanTier;
    status: TenantLifecycleStatus;
    usersCount: number;
    createdAt: string;
  }>;
}

export interface AdminTenantRowDto {
  id: string;
  slug: string;
  legalName: string;
  tradeName: string;
  businessType: string;
  industryPreset: string;
  subscriptionPlan: SubscriptionPlanTier;
  status: TenantLifecycleStatus;
  planQuotas: TenantPlanQuotas;
  qrStoreInviteCode: string;
  enablePosCounter: boolean;
  enableOrderTakerSfa: boolean;
  enableB2bRetailerPortal: boolean;
  enableB2cEndUserPortal: boolean;
  enableCompanyDepotHub: boolean;
  usersCount: number;
  branchesCount: number;
  warehousesCount: number;
  ownerEmail: string | null;
  ownerName: string | null;
  createdAt: string;
}

export interface AdminTenantsPayload {
  tenants: AdminTenantRowDto[];
}

export interface CreatedTenantCredentialsDto {
  tenantId: string;
  slug: string;
  tradeName: string;
  qrStoreInviteCode: string;
  ownerEmail: string;
  ownerPhone: string;
  initialPassword: string | null;
  isExistingGlobalUser: boolean;
}

export interface AdminPlansPayload {
  presets: typeof PLAN_QUOTA_PRESETS;
  tenants: AdminTenantRowDto[];
  globalAnnouncements: AnnouncementItemDto[];
}

export interface AdminPermissionsPayload {
  permissions: Array<{
    id: string;
    slug: string;
    moduleName: string;
    description: string;
    isSensitiveFinancialOrCost: boolean;
  }>;
  roleTemplates: Array<{
    roleType: string;
    permissions: readonly string[];
  }>;
}

export interface AdminAuditPayload {
  activeSessions: Array<{
    id: string;
    globalUserId: string;
    userFullName: string;
    userEmail: string | null;
    tenantSlug: string | null;
    deviceName: string | null;
    ipAddress: string | null;
    createdAt: string;
    expiresAt: string;
  }>;
  syncOutbox: Array<{
    id: string;
    tenantSlug: string;
    entityTable: string;
    syncStatus: string;
    retryCount: number;
    errorMessage: string | null;
    createdAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    tenantSlug: string;
    actorName: string | null;
    moduleName: string;
    actionType: string;
    entityTable: string;
    ipAddress: string | null;
    createdAt: string;
  }>;
}
