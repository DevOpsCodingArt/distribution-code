export type ScreenId =
  | "ADMIN_OVERVIEW"
  | "ADMIN_TENANTS"
  | "ADMIN_PLANS"
  | "ADMIN_PERMISSIONS"
  | "ADMIN_AUDIT"
  | "COMPANY_OVERVIEW"
  | "COMPANY_POS"
  | "COMPANY_ORDERS"
  | "COMPANY_INVENTORY"
  | "COMPANY_CUSTOMERS"
  | "COMPANY_FINANCE"
  | "COMPANY_SETTINGS"
  | "PORTAL";

export interface RoutePermissionRule {
  screenId: ScreenId;
  title: string;
  shortTitle: string;
  shortcutKey: string;
  path: string;
  requiredPermissions: readonly string[];
  description: string;
}

export const ROUTE_PERMISSIONS: readonly RoutePermissionRule[] = [
  {
    screenId: "ADMIN_OVERVIEW",
    title: "Platform Overview",
    shortTitle: "Overview",
    shortcutKey: "F1",
    path: "/admin",
    requiredPermissions: ["admin.manage_tenants"],
    description: "SaaS platform KPIs, active distributors, and system health.",
  },
  {
    screenId: "ADMIN_TENANTS",
    title: "Distributor Tenants",
    shortTitle: "Distributors",
    shortcutKey: "F2",
    path: "/admin/tenants",
    requiredPermissions: ["admin.manage_tenants"],
    description: "Onboard distributor companies, primary branches, and branding.",
  },
  {
    screenId: "ADMIN_PLANS",
    title: "Plans & Feature Modules",
    shortTitle: "Plans & Modules",
    shortcutKey: "F3",
    path: "/admin/plans",
    requiredPermissions: ["admin.manage_tenants"],
    description: "Manage subscription tiers and tenant feature toggles.",
  },
  {
    screenId: "ADMIN_PERMISSIONS",
    title: "Global RBAC Catalog",
    shortTitle: "RBAC Catalog",
    shortcutKey: "F4",
    path: "/admin/permissions",
    requiredPermissions: ["admin.manage_tenants"],
    description: "Inspect global module.action permissions and system defaults.",
  },
  {
    screenId: "ADMIN_AUDIT",
    title: "Platform Audit & Health",
    shortTitle: "System Audit",
    shortcutKey: "F5",
    path: "/admin/audit",
    requiredPermissions: ["admin.manage_tenants"],
    description: "Monitor auth sessions, sync queues, and platform audit logs.",
  },
  {
    screenId: "COMPANY_OVERVIEW",
    title: "Company Overview",
    shortTitle: "Overview",
    shortcutKey: "F1",
    path: "/company",
    requiredPermissions: ["dashboard.view_kpi"],
    description: "Executive distributor KPIs, stock summary, and credit alerts.",
  },
  {
    screenId: "COMPANY_POS",
    title: "Counter POS Terminal (D-01)",
    shortTitle: "POS Terminal",
    shortcutKey: "F2",
    path: "/company/pos",
    requiredPermissions: ["pos.counter_bill"],
    description: "Keyboard-first barcode billing, held bills, returns, and shifts.",
  },
  {
    screenId: "COMPANY_ORDERS",
    title: "Orders & Dispatch (D-02 / M-03)",
    shortTitle: "Orders & Dispatch",
    shortcutKey: "F3",
    path: "/company/orders",
    requiredPermissions: ["orders.soft_lock", "dispatch.manage_epod"],
    description: "Omnichannel order queue, soft-locks, load sheets, and e-POD.",
  },
  {
    screenId: "COMPANY_INVENTORY",
    title: "Products & Stock (D-03)",
    shortTitle: "Products & Stock",
    shortcutKey: "F4",
    path: "/company/inventory",
    requiredPermissions: ["inventory.blind_grn"],
    description: "Catalog, UOM, Blind GRN, POs, FEFO batches, and claims.",
  },
  {
    screenId: "COMPANY_CUSTOMERS",
    title: "Customers & Schemes",
    shortTitle: "Customers & Schemes",
    shortcutKey: "F5",
    path: "/company/customers",
    requiredPermissions: ["orders.scope_any_customer", "orders.soft_lock"],
    description: "Customer 360, credit gate rules, trade schemes, and beats.",
  },
  {
    screenId: "COMPANY_FINANCE",
    title: "Finance & Roznamcha (D-04)",
    shortTitle: "Finance & Roznamcha",
    shortcutKey: "F6",
    path: "/company/finance",
    requiredPermissions: ["finance.roznamcha"],
    description: "Daily Roznamcha, Khata ledgers, EOD handover, PDC, and GL.",
  },
  {
    screenId: "COMPANY_SETTINGS",
    title: "Team, RBAC & Settings",
    shortTitle: "Team & Settings",
    shortcutKey: "F7",
    path: "/company/settings",
    requiredPermissions: ["rbac.manage_users", "settings.white_label"],
    description: "Staff RBAC overrides, white-label branding, and approvals.",
  },
  {
    screenId: "PORTAL",
    title: "Customer Self-Service Portal",
    shortTitle: "Customer Portal",
    shortcutKey: "F8",
    path: "/portal",
    requiredPermissions: ["portal.b2b_order", "portal.b2c_shop"],
    description: "Self-only B2B bulk ordering and strict END_USER_MRP storefront.",
  },
] as const;

const SORTED_BY_SPECIFICITY = [...ROUTE_PERMISSIONS].sort(
  (a, b) => b.path.length - a.path.length
);

export function hasRoutePermission(
  rule: RoutePermissionRule,
  permissions: readonly string[]
): boolean {
  const permSet = new Set(permissions);
  return rule.requiredPermissions.some((perm) => permSet.has(perm));
}

export function getRoutePermissionByPath(
  pathname: string
): RoutePermissionRule | undefined {
  return SORTED_BY_SPECIFICITY.find(
    (rule) => pathname === rule.path || pathname.startsWith(`${rule.path}/`)
  );
}
