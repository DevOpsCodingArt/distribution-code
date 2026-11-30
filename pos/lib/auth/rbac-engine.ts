import { COMPANY_SIDEBAR_TABS, filterVisibleSidebarTabs, type FeatureFlagKey } from "@/config/sidebar-tabs";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "./permissions-catalog";
import { getPermissionMeta, type RbacRiskTier } from "./rbac-catalog-meta";

export interface EffectivePermissionInput {
  roleType: PersonaRoleType;
  permissionGroupId: string | null;
  groupSlugs: readonly string[] | null | undefined;
  overrides: ReadonlyArray<{ slug: string; isGranted: boolean }> | null | undefined;
}

/**
 * Single source of truth for effective permission resolution (used identically on server & client).
 *
 * Rules:
 * 1. When an explicit Role (`permissionGroupId`) is assigned, its permissions are the exact base
 *    (even if empty — never silently falls back to hardcoded `roleType` defaults).
 * 2. When `permissionGroupId` is null, uses `ROLE_DEFAULT_PERMISSIONS[roleType]`.
 * 3. Per-user overrides apply cleanly on top (`isGranted=true` adds, `false` removes).
 * 4. `OWNER_CEO` retains unbreakable tenant ownership anchor (`rbac.manage_users` + `account.manage_self`).
 * 5. `B2C_END_USER_BUYER` is always stripped of internal pricing tiers (`view_cost/floor/wholesale`).
 */
export function resolveEffectivePermissions(params: EffectivePermissionInput): string[] {
  const baseSlugs =
    params.permissionGroupId !== null
      ? (params.groupSlugs ?? [])
      : (ROLE_DEFAULT_PERMISSIONS[params.roleType] ?? []);

  const effective = new Set<string>(baseSlugs);
  for (const override of params.overrides ?? []) {
    if (override.isGranted) {
      effective.add(override.slug);
    } else {
      effective.delete(override.slug);
    }
  }

  if (params.roleType === "OWNER_CEO") {
    effective.add("rbac.manage_users");
    effective.add("account.manage_self");
    effective.delete("admin.manage_tenants");
    effective.delete("orders.scope_self_only");
  }

  if (params.roleType === "B2C_END_USER_BUYER") {
    effective.delete("pricing.view_cost");
    effective.delete("pricing.view_floor");
    effective.delete("pricing.view_wholesale");
  }

  return Array.from(effective).sort();
}

export type PricingVisibilityLevel =
  | "COST_AND_MARGIN"
  | "FLOOR_MSP"
  | "WHOLESALE"
  | "MRP_ONLY";

export interface AccessSimulationPreview {
  visibleScreens: Array<{ id: string; label: string; href: string }>;
  pricingVisibility: PricingVisibilityLevel;
  pricingLabel: string;
  riskCounts: Record<RbacRiskTier, number> & { total: number };
}

export function simulateAccessPreview(
  effectiveSlugs: readonly string[],
  roleType: PersonaRoleType = "BILLING_OPERATOR_POS",
  featureFlags?: Partial<Record<FeatureFlagKey, boolean>>
): AccessSimulationPreview {
  const set = new Set(effectiveSlugs);
  const effectiveForNav =
    roleType === "OWNER_CEO"
      ? Array.from(new Set([...effectiveSlugs, ...ROLE_DEFAULT_PERMISSIONS.OWNER_CEO]))
      : effectiveSlugs;

  const visibleTabs = filterVisibleSidebarTabs(COMPANY_SIDEBAR_TABS, effectiveForNav, featureFlags);

  let pricingVisibility: PricingVisibilityLevel = "MRP_ONLY";
  let pricingLabel = "MRP Only (Trade Rates & Cost Hidden)";
  if (set.has("pricing.view_cost")) {
    pricingVisibility = "COST_AND_MARGIN";
    pricingLabel = "Full Cost, Profit Margin, Floor & Wholesale";
  } else if (set.has("pricing.view_floor")) {
    pricingVisibility = "FLOOR_MSP";
    pricingLabel = "Floor MSP & Wholesale (Landed Cost Hidden)";
  } else if (set.has("pricing.view_wholesale")) {
    pricingVisibility = "WHOLESALE";
    pricingLabel = "Wholesale & Retailer Rates (Floor & Cost Hidden)";
  }

  const riskCounts: Record<RbacRiskTier, number> & { total: number } = {
    STANDARD: 0,
    FINANCIAL: 0,
    SENSITIVE: 0,
    ADMIN: 0,
    total: set.size,
  };
  for (const slug of set) {
    const tier = getPermissionMeta(slug).riskTier;
    riskCounts[tier] += 1;
  }

  return {
    visibleScreens: visibleTabs.map((t) => ({ id: t.id, label: t.label, href: t.href })),
    pricingVisibility,
    pricingLabel,
    riskCounts,
  };
}

export interface RbacSafetyCheckResult {
  ok: true;
}
export interface RbacSafetyViolation {
  ok: false;
  code: "SELF_LOCKOUT_BLOCKED" | "PRIVILEGE_ESCALATION_BLOCKED";
  message: string;
}

/**
 * Enforces anti-self-lockout (against full post-save effective permissions) and
 * anti-privilege-escalation (non-owners cannot newly grant permissions they don't hold).
 */
export function validateRbacChangeSafety(params: {
  actorUserId: string;
  actorRoleType: PersonaRoleType;
  actorIsSuperAdmin?: boolean;
  actorPermissions: readonly string[];
  targetUserId?: string | null;
  previousTargetSlugs?: readonly string[];
  nextSlugs: readonly string[];
}): RbacSafetyCheckResult | RbacSafetyViolation {
  const isOwnerOrSuper =
    params.actorRoleType === "OWNER_CEO" || Boolean(params.actorIsSuperAdmin);

  if (params.targetUserId && params.actorUserId === params.targetUserId) {
    if (!params.nextSlugs.includes("rbac.manage_users")) {
      return {
        ok: false,
        code: "SELF_LOCKOUT_BLOCKED",
        message: "You cannot remove Roles & Access Control (rbac.manage_users) from your own account.",
      };
    }
  }

  if (!isOwnerOrSuper) {
    const actorSet = new Set(params.actorPermissions);
    const prevSet = new Set(params.previousTargetSlugs ?? []);
    const escalated = params.nextSlugs.filter(
      (slug) => !actorSet.has(slug) && !prevSet.has(slug)
    );
    if (escalated.length > 0) {
      const names = escalated.slice(0, 3).map((s) => getPermissionMeta(s).label).join(", ");
      return {
        ok: false,
        code: "PRIVILEGE_ESCALATION_BLOCKED",
        message: `You cannot grant permissions you do not hold: ${names}${escalated.length > 3 ? ` (+${escalated.length - 3} more)` : ""}.`,
      };
    }
  }

  return { ok: true };
}
