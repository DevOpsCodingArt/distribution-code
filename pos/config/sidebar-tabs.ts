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
  | "inventory"
  | "retailers"
  | "endUsers"
  | "khata"
  | "finance"
  | "staff"
  | "rbac"
  | "logs"
  | "settings"
  | "tenants"
  | "plans"
  | "permissions"
  | "audit"
  | "shop"
  | "cart"
  | "claims"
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
  section?: string;
}

function toSidebarItem(
  rule: RoutePermissionRule,
  icon: SidebarIconKey,
  mobileLabel: string,
  enabledByFlag?: FeatureFlagKey,
  section?: string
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
    section,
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
  toSidebarItem(requireRule("/company"), "overview", "Home", undefined, "Operations"),
  toSidebarItem(requireRule("/company/pos"), "pos", "POS", "enablePosCounter", "Operations"),
  toSidebarItem(requireRule("/company/orders"), "orders", "Orders", undefined, "Operations"),
  toSidebarItem(requireRule("/company/dispatch"), "dispatch", "Dispatch", undefined, "Operations"),
  toSidebarItem(requireRule("/company/inventory"), "inventory", "Inventory", undefined, "Operations"),
  toSidebarItem(requireRule("/company/retailers"), "retailers", "Trade", undefined, "Directory"),
  toSidebarItem(requireRule("/company/end-users"), "endUsers", "Consumers", undefined, "Directory"),
  toSidebarItem(requireRule("/company/khata"), "khata", "Ledgers", undefined, "Financials"),
  toSidebarItem(requireRule("/company/finance"), "finance", "Finance", undefined, "Financials"),
  toSidebarItem(requireRule("/company/staff"), "staff", "Team", undefined, "Administration"),
  toSidebarItem(requireRule("/company/rbac"), "rbac", "Access", undefined, "Administration"),
  toSidebarItem(requireRule("/company/logs"), "logs", "Audit", undefined, "Administration"),
  toSidebarItem(requireRule("/company/settings"), "settings", "Settings", undefined, "Administration"),
];

export const PORTAL_NAV_TABS: readonly SidebarTabItem[] = [
  toSidebarItem(requireRule("/portal"), "shop", "Shop"),
  toSidebarItem(requireRule("/portal/cart"), "cart", "Cart"),
  toSidebarItem(requireRule("/portal/orders"), "orders", "Orders"),
  toSidebarItem(requireRule("/portal/khata"), "khata", "Khata"),
  toSidebarItem(requireRule("/portal/claims"), "claims", "Claims"),
  toSidebarItem(requireRule("/portal/account"), "account", "Account"),
];

export function isSidebarTabActive(pathname: string, tabHref: string): boolean {
  if (pathname === tabHref) {
    return true;
  }
  if (tabHref === "/admin" || tabHref === "/company" || tabHref === "/portal") {
    return false;
  }
  return pathname.startsWith(`${tabHref}/`);
}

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
        screenId: "COMPANY_INVENTORY",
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
