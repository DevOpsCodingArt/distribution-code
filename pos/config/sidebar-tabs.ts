import {
  ROUTE_PERMISSIONS,
  hasRoutePermission,
  type RoutePermissionRule,
} from "./route-permissions";

export type FeatureFlagKey =
  | "enablePosCounter"
  | "enableOrderTakerSfa"
  | "enableB2bRetailerPortal"
  | "enableB2cEndUserPortal";

export interface SidebarTabItem {
  id: string;
  label: string;
  href: string;
  shortcutKey: string;
  requiredPermissions: readonly string[];
  enabledByFlag?: FeatureFlagKey;
}

function toSidebarItem(
  rule: RoutePermissionRule,
  enabledByFlag?: FeatureFlagKey
): SidebarTabItem {
  return {
    id: rule.screenId,
    label: rule.shortTitle,
    href: rule.path,
    shortcutKey: rule.shortcutKey,
    requiredPermissions: rule.requiredPermissions,
    enabledByFlag,
  };
}

const byPath = new Map(ROUTE_PERMISSIONS.map((rule) => [rule.path, rule]));

function requireRule(path: string): RoutePermissionRule {
  const rule = byPath.get(path);
  if (!rule) {
    throw new Error(`Missing route rule for sidebar path: ${path}`);
  }
  return rule;
}

export const ADMIN_SIDEBAR_TABS: readonly SidebarTabItem[] = [
  toSidebarItem(requireRule("/admin")),
  toSidebarItem(requireRule("/admin/tenants")),
  toSidebarItem(requireRule("/admin/plans")),
  toSidebarItem(requireRule("/admin/permissions")),
  toSidebarItem(requireRule("/admin/audit")),
];

export const COMPANY_SIDEBAR_TABS: readonly SidebarTabItem[] = [
  toSidebarItem(requireRule("/company")),
  toSidebarItem(requireRule("/company/pos"), "enablePosCounter"),
  toSidebarItem(requireRule("/company/orders")),
  toSidebarItem(requireRule("/company/inventory")),
  toSidebarItem(requireRule("/company/customers")),
  toSidebarItem(requireRule("/company/finance")),
  toSidebarItem(requireRule("/company/settings")),
];

export function filterVisibleSidebarTabs(
  tabs: readonly SidebarTabItem[],
  permissions: readonly string[],
  featureFlags?: Partial<Record<FeatureFlagKey, boolean>>
): SidebarTabItem[] {
  return tabs.filter((tab) => {
    if (tab.enabledByFlag && featureFlags?.[tab.enabledByFlag] === false) {
      return false;
    }
    return hasRoutePermission(
      {
        screenId: "COMPANY_OVERVIEW",
        title: tab.label,
        shortTitle: tab.label,
        shortcutKey: tab.shortcutKey,
        path: tab.href,
        requiredPermissions: tab.requiredPermissions,
        description: "",
      },
      permissions
    );
  });
}
