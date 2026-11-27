export type ScreenId =
  | "ADMIN_OVERVIEW"
  | "ADMIN_TENANTS"
  | "ADMIN_PLANS"
  | "ADMIN_PERMISSIONS"
  | "ADMIN_AUDIT"
  | "ADMIN_NOTIFICATIONS"
  | "COMPANY_DASHBOARD"
  | "COMPANY_SALES"
  | "COMPANY_POS"
  | "COMPANY_ORDERS"
  | "COMPANY_DISPATCH"
  | "COMPANY_INVENTORY"
  | "COMPANY_RETAILERS"
  | "COMPANY_END_USERS"
  | "COMPANY_KHATA"
  | "COMPANY_FINANCE"
  | "COMPANY_STAFF"
  | "COMPANY_RBAC"
  | "COMPANY_LOGS"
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
  "inventory.blind_grn", "inventory.transfer_stock", "customers.manage_b2b", "customers.manage_b2c",
  "khata.manage_ledgers", "finance.roznamcha", "finance.manual_journal", "staff.manage_members",
  "rbac.manage_users", "rbac.approve_requests", "audit.view_logs", "audit.export_logs",
  "account.manage_self", "settings.white_label", "dashboard.view_kpi", "pos.counter_bill",
  "pos.apply_discount", "sales.print_documents", "orders.soft_lock", "orders.scope_any_customer",
  "dispatch.create_load_sheet", "dispatch.manage_epod", "claims.inspect", "depot.consignment",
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
    screenId: "COMPANY_DASHBOARD",
    title: "Executive Dashboard",
    shortTitle: "Dashboard",
    shortcutKey: "F1",
    path: "/company",
    requiredPermissions: ["dashboard.view_kpi", "rbac.manage_users"],
    description: "Sales velocity, cash & receivables summary, stock alerts, and operational overview.",
  },
  {
    screenId: "COMPANY_SALES",
    title: "Sales & Dispatch",
    shortTitle: "Sales & Dispatch",
    shortcutKey: "F2",
    path: "/company/sales",
    requiredPermissions: [
      "pos.counter_bill",
      "orders.soft_lock",
      "orders.scope_any_customer",
      "dispatch.manage_epod",
      "rbac.manage_users",
    ],
    description: "Unified shop-first POS desk, field orders, stock soft-locks, load sheets, and e-POD dispatch.",
  },
  {
    screenId: "COMPANY_POS",
    title: "Point of Sale",
    shortTitle: "Point of Sale",
    shortcutKey: "F2",
    path: "/company/pos",
    requiredPermissions: ["pos.counter_bill", "rbac.manage_users"],
    description: "Counter billing for consumers and trade buyers, receipts, returns, and shift handover.",
  },
  {
    screenId: "COMPANY_ORDERS",
    title: "Sales Orders",
    shortTitle: "Sales Orders",
    shortcutKey: "F3",
    path: "/company/orders",
    requiredPermissions: ["orders.soft_lock", "orders.scope_any_customer", "rbac.manage_users"],
    description: "Field order taker bookings, portal orders, stock reservations, and invoicing.",
  },
  {
    screenId: "COMPANY_DISPATCH",
    title: "Dispatch & Fleet",
    shortTitle: "Dispatch & Fleet",
    shortcutKey: "F4",
    path: "/company/dispatch",
    requiredPermissions: ["dispatch.manage_epod", "rbac.manage_users"],
    description: "Vehicle load sheets, driver route manifests, e-POD delivery confirmation, and COD drops.",
  },
  {
    screenId: "COMPANY_INVENTORY",
    title: "Inventory & Stock",
    shortTitle: "Inventory",
    shortcutKey: "F5",
    path: "/company/inventory",
    requiredPermissions: ["inventory.blind_grn", "rbac.manage_users"],
    description: "Products, multi-UOM & pricing tiers, stock intake, warehouses, batches, and balances.",
  },
  {
    screenId: "COMPANY_RETAILERS",
    title: "Wholesale & Retail Accounts",
    shortTitle: "Wholesale & Retail",
    shortcutKey: "F6",
    path: "/company/retailers",
    requiredPermissions: [
      "customers.manage_b2b",
      "orders.scope_any_customer",
      "orders.soft_lock",
      "rbac.manage_users",
    ],
    description: "B2B retailers, wholesalers, sub-distributors, credit limits, special rates, and route beats.",
  },
  {
    screenId: "COMPANY_END_USERS",
    title: "Direct Consumers",
    shortTitle: "Direct Consumers",
    shortcutKey: "F7",
    path: "/company/end-users",
    requiredPermissions: [
      "customers.manage_b2c",
      "pos.counter_bill",
      "orders.scope_any_customer",
      "rbac.manage_users",
    ],
    description: "B2C consumer directory (MRP & VIP), delivery addresses, loyalty points, and portal access.",
  },
  {
    screenId: "COMPANY_KHATA",
    title: "Party Ledgers & Collections",
    shortTitle: "Party Ledgers",
    shortcutKey: "F8",
    path: "/company/khata",
    requiredPermissions: [
      "khata.manage_ledgers",
      "finance.roznamcha",
      "dispatch.manage_epod",
      "rbac.manage_users",
    ],
    description: "Customer & supplier Khata ledgers, collections, overdue recovery, and statements.",
  },
  {
    screenId: "COMPANY_FINANCE",
    title: "Finance & Treasury",
    shortTitle: "Finance",
    shortcutKey: "F9",
    path: "/company/finance",
    requiredPermissions: ["finance.roznamcha", "dashboard.view_kpi", "rbac.manage_users"],
    description: "Daily cashbook (Roznamcha), expenses, cheque vault, EOD cash handover, and general ledger.",
  },
  {
    screenId: "COMPANY_STAFF",
    title: "Team Directory",
    shortTitle: "Team Members",
    shortcutKey: "F10",
    path: "/company/staff",
    requiredPermissions: ["staff.manage_members", "rbac.manage_users"],
    description: "Manage order takers, delivery drivers, van salesmen, cashiers, and warehouse staff.",
  },
  {
    screenId: "COMPANY_RBAC",
    title: "Roles & Access Control",
    shortTitle: "Access Control",
    shortcutKey: "",
    path: "/company/rbac",
    requiredPermissions: ["rbac.manage_users", "rbac.approve_requests"],
    description: "Permission groups, per-user granular overrides, and maker-checker approvals.",
  },
  {
    screenId: "COMPANY_LOGS",
    title: "Audit Trail & Sessions",
    shortTitle: "Audit Trail",
    shortcutKey: "",
    path: "/company/logs",
    requiredPermissions: ["audit.view_logs", "rbac.manage_users"],
    description: "Immutable activity audit trail, before/after diffs, and active login sessions.",
  },
  {
    screenId: "COMPANY_SETTINGS",
    title: "Account & Organization Settings",
    shortTitle: "Settings",
    shortcutKey: "",
    path: "/company/settings",
    requiredPermissions: COMPANY_STAFF_ACCESS_PERMISSIONS,
    description: "Personal profile & password, organization branches, white-label branding, and rules.",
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
