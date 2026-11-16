export type ScreenId =
  | "ADMIN_OVERVIEW"
  | "ADMIN_TENANTS"
  | "ADMIN_PLANS"
  | "ADMIN_PERMISSIONS"
  | "ADMIN_AUDIT"
  | "ADMIN_NOTIFICATIONS"
  | "COMPANY_OVERVIEW"
  | "COMPANY_POS"
  | "COMPANY_ORDERS"
  | "COMPANY_DISPATCH"
  | "COMPANY_PRODUCTS"
  | "COMPANY_INVENTORY"
  | "COMPANY_CLAIMS"
  | "COMPANY_CUSTOMERS"
  | "COMPANY_FINANCE"
  | "COMPANY_SETTINGS"
  | "COMPANY_NOTIFICATIONS"
  | "PORTAL"
  | "PORTAL_CART"
  | "PORTAL_ORDERS"
  | "PORTAL_KHATA"
  | "PORTAL_CLAIMS"
  | "PORTAL_ACCOUNT"
  | "PORTAL_NOTIFICATIONS";

export const COMPANY_STAFF_ACCESS_PERMISSIONS: readonly string[] = [
  "dashboard.view_kpi",
  "pos.counter_bill",
  "orders.soft_lock",
  "dispatch.manage_epod",
  "inventory.blind_grn",
  "claims.inspect",
  "finance.roznamcha",
  "depot.consignment",
  "rbac.manage_users",
  "settings.white_label",
  "notifications.manage_announcements",
];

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
    screenId: "ADMIN_NOTIFICATIONS",
    title: "Platform Notifications Inbox",
    shortTitle: "Notifications",
    shortcutKey: "",
    path: "/admin/notifications",
    requiredPermissions: ["admin.manage_tenants"],
    description: "Inspect all SaaS platform alerts and system notifications.",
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
    title: "Orders Desk (D-02)",
    shortTitle: "Orders Desk",
    shortcutKey: "F3",
    path: "/company/orders",
    requiredPermissions: ["orders.soft_lock"],
    description: "Omnichannel order queue, SQL soft-lock overrides, and invoices.",
  },
  {
    screenId: "COMPANY_DISPATCH",
    title: "Dispatch & e-POD (M-03)",
    shortTitle: "Dispatch & e-POD",
    shortcutKey: "F4",
    path: "/company/dispatch",
    requiredPermissions: ["dispatch.manage_epod"],
    description: "Route load sheets, driver manifest, COD drops, and e-POD.",
  },
  {
    screenId: "COMPANY_PRODUCTS",
    title: "Catalog & Pricing",
    shortTitle: "Catalog & Pricing",
    shortcutKey: "F5",
    path: "/company/products",
    requiredPermissions: [
      "inventory.blind_grn",
      "orders.soft_lock",
      "pos.counter_bill",
      "pricing.view_cost",
    ],
    description: "SKU master, barcodes, multi-UOM conversions, tiers, and schemes.",
  },
  {
    screenId: "COMPANY_INVENTORY",
    title: "Warehouse & Purchases (D-03)",
    shortTitle: "Warehouse & POs",
    shortcutKey: "F6",
    path: "/company/inventory",
    requiredPermissions: ["inventory.blind_grn"],
    description: "6 stock buckets, Blind GRN intake, local POs, FEFO batches, transfers.",
  },
  {
    screenId: "COMPANY_CLAIMS",
    title: "Claims & Returns",
    shortTitle: "Claims & Returns",
    shortcutKey: "F7",
    path: "/company/claims",
    requiredPermissions: ["claims.inspect", "inventory.blind_grn"],
    description: "Customer RMA returns, quarantine grading, and supplier claim dossiers.",
  },
  {
    screenId: "COMPANY_CUSTOMERS",
    title: "Customers & Field",
    shortTitle: "Customers & Field",
    shortcutKey: "F8",
    path: "/company/customers",
    requiredPermissions: ["orders.scope_any_customer", "orders.soft_lock"],
    description: "Customer 360 directory, credit rules, route beats, and field targets.",
  },
  {
    screenId: "COMPANY_FINANCE",
    title: "Finance & Roznamcha (D-04)",
    shortTitle: "Finance & Ledger",
    shortcutKey: "F9",
    path: "/company/finance",
    requiredPermissions: ["finance.roznamcha"],
    description: "Daily Roznamcha, Khata ledgers, EOD handover, PDC vault, and GL.",
  },
  {
    screenId: "COMPANY_SETTINGS",
    title: "Team, RBAC & Settings",
    shortTitle: "Team & Settings",
    shortcutKey: "F10",
    path: "/company/settings",
    requiredPermissions: ["rbac.manage_users", "settings.white_label"],
    description: "Staff RBAC overrides, branches, white-label branding, approvals.",
  },
  {
    screenId: "COMPANY_NOTIFICATIONS",
    title: "Notifications Inbox",
    shortTitle: "Notifications",
    shortcutKey: "",
    path: "/company/notifications",
    requiredPermissions: COMPANY_STAFF_ACCESS_PERMISSIONS,
    description: "View all order, chat, credit, stock, and system notifications.",
  },
  {
    screenId: "PORTAL",
    title: "Customer Self-Service Catalog",
    shortTitle: "Catalog",
    shortcutKey: "F1",
    path: "/portal",
    requiredPermissions: ["portal.b2b_order", "portal.b2c_shop"],
    description: "Self-only B2B bulk catalog and strict END_USER_MRP storefront.",
  },
  {
    screenId: "PORTAL_CART",
    title: "Cart & Checkout",
    shortTitle: "Cart",
    shortcutKey: "F2",
    path: "/portal/cart",
    requiredPermissions: ["portal.b2b_order", "portal.b2c_shop"],
    description: "Scheme savings summary, delivery slot countdown, and checkout.",
  },
  {
    screenId: "PORTAL_ORDERS",
    title: "My Orders & Tracking",
    shortTitle: "My Orders",
    shortcutKey: "F3",
    path: "/portal/orders",
    requiredPermissions: ["portal.b2b_order", "portal.b2c_shop"],
    description: "Track placed orders, dispatch status, and delivery OTP.",
  },
  {
    screenId: "PORTAL_KHATA",
    title: "My Khata & Statements",
    shortTitle: "My Khata",
    shortcutKey: "F4",
    path: "/portal/khata",
    requiredPermissions: ["portal.b2b_order"],
    description: "Retailer credit limit, unpaid invoices, and ledger statements.",
  },
  {
    screenId: "PORTAL_CLAIMS",
    title: "My Claims & Returns",
    shortTitle: "My Claims",
    shortcutKey: "F5",
    path: "/portal/claims",
    requiredPermissions: ["portal.b2b_order"],
    description: "Submit damaged/expired batch claims and track credit notes.",
  },
  {
    screenId: "PORTAL_ACCOUNT",
    title: "Account & Connected Stores",
    shortTitle: "Account",
    shortcutKey: "F6",
    path: "/portal/account",
    requiredPermissions: ["portal.b2b_order", "portal.b2c_shop"],
    description: "Delivery addresses, QR store connect, and multi-store switcher.",
  },
  {
    screenId: "PORTAL_NOTIFICATIONS",
    title: "My Notifications Inbox",
    shortTitle: "Notifications",
    shortcutKey: "",
    path: "/portal/notifications",
    requiredPermissions: ["portal.b2b_order", "portal.b2c_shop"],
    description: "View all order, dispatch, claim, and chat notifications.",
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
