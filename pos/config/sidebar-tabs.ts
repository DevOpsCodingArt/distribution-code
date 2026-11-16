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

export type SidebarIconKey =
  | "overview"
  | "pos"
  | "orders"
  | "dispatch"
  | "products"
  | "inventory"
  | "claims"
  | "customers"
  | "finance"
  | "settings"
  | "tenants"
  | "plans"
  | "permissions"
  | "audit"
  | "shop"
  | "cart"
  | "khata"
  | "account";

export interface SidebarTabItem {
  id: string;
  label: string;
  mobileLabel: string;
  icon: SidebarIconKey;
  href: string;
  shortcutKey: string;
  requiredPermissions: readonly string[];
  enabledByFlag?: FeatureFlagKey;
}

function toSidebarItem(
  rule: RoutePermissionRule,
  icon: SidebarIconKey,
  mobileLabel: string,
  enabledByFlag?: FeatureFlagKey
): SidebarTabItem {
  return {
    id: rule.screenId,
    label: rule.shortTitle,
    mobileLabel,
    icon,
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
  toSidebarItem(requireRule("/admin"), "overview", "Home"),
  toSidebarItem(requireRule("/admin/tenants"), "tenants", "Tenants"),
  toSidebarItem(requireRule("/admin/plans"), "plans", "Plans"),
  toSidebarItem(requireRule("/admin/permissions"), "permissions", "RBAC"),
  toSidebarItem(requireRule("/admin/audit"), "audit", "Audit"),
];

export const COMPANY_SIDEBAR_TABS: readonly SidebarTabItem[] = [
  toSidebarItem(requireRule("/company"), "overview", "Home"),
  toSidebarItem(requireRule("/company/pos"), "pos", "POS", "enablePosCounter"),
  toSidebarItem(requireRule("/company/orders"), "orders", "Orders"),
  toSidebarItem(requireRule("/company/dispatch"), "dispatch", "Dispatch"),
  toSidebarItem(requireRule("/company/products"), "products", "Catalog"),
  toSidebarItem(requireRule("/company/inventory"), "inventory", "Stock"),
  toSidebarItem(requireRule("/company/claims"), "claims", "Claims"),
  toSidebarItem(requireRule("/company/customers"), "customers", "Clients"),
  toSidebarItem(requireRule("/company/finance"), "finance", "Finance"),
  toSidebarItem(requireRule("/company/settings"), "settings", "Team"),
];

export const PORTAL_NAV_TABS: readonly SidebarTabItem[] = [
  toSidebarItem(requireRule("/portal"), "shop", "Shop"),
  toSidebarItem(requireRule("/portal/cart"), "cart", "Cart"),
  toSidebarItem(requireRule("/portal/orders"), "orders", "Orders"),
  toSidebarItem(requireRule("/portal/khata"), "khata", "Khata"),
  toSidebarItem(requireRule("/portal/claims"), "claims", "Claims"),
  toSidebarItem(requireRule("/portal/account"), "account", "Account"),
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
