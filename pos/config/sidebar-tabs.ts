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
  toSidebarItem(requireRule("/company"), "overview", "Command", undefined, "Operations"),
  toSidebarItem(requireRule("/company/sales"), "pos", "Sales", undefined, "Operations"),
  toSidebarItem(requireRule("/company/inventory"), "inventory", "Inventory", undefined, "Operations"),
  toSidebarItem(requireRule("/company/retailers"), "retailers", "Trade", undefined, "Directory"),
  toSidebarItem(requireRule("/company/end-users"), "endUsers", "Consumers", undefined, "Directory"),
  toSidebarItem(requireRule("/company/khata"), "khata", "Khata", undefined, "Finance & Audit"),
  toSidebarItem(requireRule("/company/finance"), "finance", "Finance", undefined, "Finance & Audit"),
  toSidebarItem(requireRule("/company/logs"), "logs", "Audit", undefined, "Finance & Audit"),
  toSidebarItem(requireRule("/company/staff"), "staff", "Team", undefined, "Administration"),
  toSidebarItem(requireRule("/company/rbac"), "rbac", "Access", undefined, "Administration"),
  toSidebarItem(requireRule("/company/settings"), "settings", "Settings", undefined, "Administration"),
];

const COMPANY_MOBILE_PRIMARY_ORDER: readonly string[] = [
  "/company",
  "/company/sales",
  "/company/inventory",
  "/company/khata",
];

export function splitMobileSidebarTabs(tabs: readonly SidebarTabItem[]): {
  primaryTabs: SidebarTabItem[];
  secondaryTabs: SidebarTabItem[];
} {
  const isCompanySet = tabs.some((t) => t.href.startsWith("/company"));
  if (!isCompanySet) {
    return {
      primaryTabs: tabs.slice(0, 4),
      secondaryTabs: tabs.slice(4),
    };
  }
  const byHref = new Map(tabs.map((t) => [t.href, t]));
  const primaryTabs: SidebarTabItem[] = [];
  for (const href of COMPANY_MOBILE_PRIMARY_ORDER) {
    const found = byHref.get(href);
    if (found) primaryTabs.push(found);
  }
  if (primaryTabs.length < 4) {
    for (const tab of tabs) {
      if (primaryTabs.length >= 4) break;
      if (!primaryTabs.some((p) => p.href === tab.href)) primaryTabs.push(tab);
    }
  }
  const primarySet = new Set(primaryTabs.map((t) => t.href));
  const secondaryTabs = tabs.filter((t) => !primarySet.has(t.href));
  return { primaryTabs, secondaryTabs };
}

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
