import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "./permissions-catalog";

export type RbacDomainId =
  | "DASHBOARD"
  | "POS_SALES"
  | "ORDERS_DISPATCH"
  | "INVENTORY"
  | "DIRECTORY"
  | "FINANCE_KHATA"
  | "PRICING"
  | "ADMIN_SETTINGS";

export type RbacRiskTier = "STANDARD" | "FINANCIAL" | "SENSITIVE" | "ADMIN";

export interface RbacDomainMeta {
  id: RbacDomainId;
  title: string;
  subtitle: string;
  order: number;
}

export interface RbacPermissionMeta {
  slug: string;
  label: string;
  summary: string;
  domain: RbacDomainId;
  riskTier: RbacRiskTier;
  tenantAssignable: boolean;
}

export interface RbacQuickTemplate {
  id: string;
  name: string;
  description: string;
  rolePreset: PersonaRoleType;
  permissionSlugs: readonly string[];
}

export const RBAC_DOMAINS: readonly RbacDomainMeta[] = [
  { id: "DASHBOARD", title: "Command Center & BI", subtitle: "Executive KPIs, branch velocity, and daily summaries", order: 1 },
  { id: "POS_SALES", title: "POS & Counter Billing", subtitle: "Counter sales, discounts, floor overrides, and receipts", order: 2 },
  { id: "ORDERS_DISPATCH", title: "Field Orders & Fleet Dispatch", subtitle: "Order booking, soft-locks, load sheets, and delivery e-POD", order: 3 },
  { id: "INVENTORY", title: "Inventory, GRN & Depot", subtitle: "Catalog, batches, blind receiving, transfers, claims, and 3PL depot", order: 4 },
  { id: "DIRECTORY", title: "Customers & Route Beats", subtitle: "B2B retailers/wholesalers, beats, and direct B2C consumers", order: 5 },
  { id: "FINANCE_KHATA", title: "Khata, Roznamcha & GL", subtitle: "Party ledgers, cashbook, expenses, cheques, and journals", order: 6 },
  { id: "PRICING", title: "Pricing & Margin Visibility", subtitle: "Controls who sees landed cost, floor MSP, and trade rates", order: 7 },
  { id: "ADMIN_SETTINGS", title: "Team, Access & Organization", subtitle: "Staff, roles, approvals, audit logs, branding, and ticker alerts", order: 8 },
] as const;

const m = (
  slug: string,
  label: string,
  summary: string,
  domain: RbacDomainId,
  riskTier: RbacRiskTier = "STANDARD",
  tenantAssignable = true
): RbacPermissionMeta => ({ slug, label, summary, domain, riskTier, tenantAssignable });

export const RBAC_PERMISSION_META_LIST: readonly RbacPermissionMeta[] = [
  m("admin.manage_tenants", "SaaS Platform Super Admin", "Platform-level distributor onboarding and governance.", "ADMIN_SETTINGS", "ADMIN", false),

  // 1. Command Center
  m("dashboard.view_kpi", "View Executive Dashboard", "See branch revenue, receivables, cashflow, and KPI alerts.", "DASHBOARD", "FINANCIAL"),

  // 2. POS & Counter Billing
  m("pos.counter_bill", "Operate Counter POS", "Create counter bills, open/close cashier shifts, and take counter payments.", "POS_SALES", "STANDARD"),
  m("pos.apply_discount", "Apply Counter Discounts", "Give item-level or invoice-level discounts during POS billing.", "POS_SALES", "FINANCIAL"),
  m("pos.override_floor_price", "Override Minimum Floor Price", "Sell below minimum selling price (MSP) without waiting for remote approval.", "POS_SALES", "SENSITIVE"),
  m("sales.print_documents", "Print Invoices & Thermal Slips", "Print A4 invoices, delivery challans, 80mm slips, and route load sheets.", "POS_SALES", "STANDARD"),

  // 3. Field Orders & Dispatch
  m("orders.soft_lock", "Book & Manage Sales Orders", "Create orders, view stock soft-locks, and manage order workflow.", "ORDERS_DISPATCH", "STANDARD"),
  m("orders.scope_any_customer", "Order for Any Assigned Shop", "Place and inspect orders on behalf of retailers or walk-in buyers.", "ORDERS_DISPATCH", "STANDARD"),
  m("orders.override_soft_lock", "Preempt Field Soft-Locks", "Release another order's stock lock to prioritize counter billing.", "ORDERS_DISPATCH", "SENSITIVE"),
  m("orders.scope_self_only", "Self-Only Portal Buyer Scope", "Restrict account strictly to its own linked customer profile (Portal only).", "ORDERS_DISPATCH", "STANDARD"),
  m("dispatch.create_load_sheet", "Create Load Sheets & Dispatch Gate", "Consolidate orders into vehicle pick lists and authorize gate dispatch.", "ORDERS_DISPATCH", "STANDARD"),
  m("dispatch.manage_epod", "Deliveries, e-POD & COD Drops", "Confirm route deliveries, capture signatures/OTP, and log COD drops.", "ORDERS_DISPATCH", "STANDARD"),

  // 4. Inventory, GRN & Depot
  m("inventory.blind_grn", "Manage Products & Receive Stock (GRN)", "Edit product catalog, warehouses, pricing tiers, and blind GRN stock intake.", "INVENTORY", "STANDARD"),
  m("inventory.transfer_stock", "Transfer Stock Between Godowns & Vans", "Move FEFO batches between warehouses and delivery vehicles.", "INVENTORY", "STANDARD"),
  m("claims.inspect", "Inspect Returns & Damage Claims", "Inspect customer RMA returns, quarantine stock, and process supplier claims.", "INVENTORY", "STANDARD"),
  m("depot.consignment", "Access Company Depot (3PL Consignment)", "Manage principal company consignment stock and depot conversions.", "INVENTORY", "FINANCIAL"),

  // 5. Customers & Route Beats
  m("customers.manage_b2b", "Manage B2B Trade Accounts & Beats", "Add/edit wholesalers, retailers, credit limits, special rates, and beats.", "DIRECTORY", "STANDARD"),
  m("customers.manage_b2c", "Manage Direct B2C Consumers", "Add/edit walk-in and online direct buyers, addresses, and VIP status.", "DIRECTORY", "STANDARD"),
  m("portal.b2b_order", "B2B Retailer Portal Access", "Sign in to B2B self-service ordering portal (external retailers only).", "DIRECTORY", "STANDARD"),
  m("portal.b2c_shop", "B2C Storefront Access", "Sign in to B2C MRP storefront (external consumers only).", "DIRECTORY", "STANDARD"),

  // 6. Khata & Finance
  m("khata.manage_ledgers", "Manage Party Khata & Collections", "Record customer/supplier payments, view balances, and print statements.", "FINANCE_KHATA", "FINANCIAL"),
  m("finance.roznamcha", "Daily Roznamcha, Expenses & EOD", "Access cashbook, operating expenses, cheque vault, and cashier EOD handover.", "FINANCE_KHATA", "FINANCIAL"),
  m("finance.manual_journal", "Post Manual General Ledger Journals", "Create manual GL adjustment vouchers and inspect trial balance.", "FINANCE_KHATA", "SENSITIVE"),

  // 7. Pricing & Margin Visibility
  m("pricing.view_wholesale", "View Wholesale & Retailer Rates", "See Tier 1 wholesaler and Tier 2 retailer trade price lists.", "PRICING", "STANDARD"),
  m("pricing.view_floor", "View Floor Price (MSP) & Clearance", "See minimum selling floor prices and configure batch clearance pricing.", "PRICING", "SENSITIVE"),
  m("pricing.view_cost", "View Landed Cost & Profit Margins", "See supplier purchase cost, supplier payables, and gross profit margins.", "PRICING", "SENSITIVE"),

  // 8. Team, Access & Settings
  m("staff.manage_members", "Manage Team Directory & Assignments", "Onboard staff, edit details, reset passwords, and assign beats/vehicles.", "ADMIN_SETTINGS", "ADMIN"),
  m("rbac.manage_users", "Manage Roles & Access Control", "Create/edit roles, assign permissions, and configure per-user exceptions.", "ADMIN_SETTINGS", "ADMIN"),
  m("rbac.approve_requests", "Approve Maker-Checker Requests", "Approve or reject credit holds, floor bargains, stock write-offs, and claims.", "ADMIN_SETTINGS", "ADMIN"),
  m("audit.view_logs", "Inspect Audit Trail & Active Sessions", "Read immutable before/after activity logs and inspect user devices.", "ADMIN_SETTINGS", "ADMIN"),
  m("audit.export_logs", "Export Compliance Audit Logs", "Download audit trail CSV/JSON reports for management or tax review.", "ADMIN_SETTINGS", "ADMIN"),
  m("settings.white_label", "Company Profile, Branding & Rules", "Edit NTN/STRN, branches, logos, theme colors, channels, and workflow rules.", "ADMIN_SETTINGS", "ADMIN"),
  m("notifications.manage_announcements", "Publish Ticker Announcements", "Post or dismiss scrolling system/maintenance announcements for staff & portal.", "ADMIN_SETTINGS", "ADMIN"),
  m("account.manage_self", "Personal Profile & Password", "Edit own name, photo, password, and revoke own device sessions.", "ADMIN_SETTINGS", "STANDARD"),
] as const;

export const RBAC_PERMISSION_META_BY_SLUG: ReadonlyMap<string, RbacPermissionMeta> = new Map(
  RBAC_PERMISSION_META_LIST.map((item) => [item.slug, item])
);

export function getPermissionMeta(slug: string): RbacPermissionMeta {
  const found = RBAC_PERMISSION_META_BY_SLUG.get(slug);
  if (found) return found;
  const [mod = "general", act = slug] = slug.split(".");
  return {
    slug,
    label: act.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    summary: `Capability ${slug} in ${mod} module.`,
    domain: "ADMIN_SETTINGS",
    riskTier: "STANDARD",
    tenantAssignable: slug !== "admin.manage_tenants",
  };
}

export const RBAC_QUICK_TEMPLATES: readonly RbacQuickTemplate[] = [
  {
    id: "branch-manager",
    name: "Branch Manager",
    description: "Full branch operations, approvals, finance oversight, and team management without GL/branding.",
    rolePreset: "OPERATIONS_MANAGER",
    permissionSlugs: [
      "dashboard.view_kpi", "pos.counter_bill", "pos.apply_discount", "pos.override_floor_price",
      "sales.print_documents", "orders.soft_lock", "orders.override_soft_lock", "orders.scope_any_customer",
      "inventory.blind_grn", "inventory.transfer_stock", "claims.inspect", "dispatch.create_load_sheet",
      "dispatch.manage_epod", "customers.manage_b2b", "customers.manage_b2c", "khata.manage_ledgers",
      "finance.roznamcha", "pricing.view_wholesale", "pricing.view_floor", "staff.manage_members",
      "rbac.approve_requests", "audit.view_logs", "account.manage_self",
    ],
  },
  {
    id: "pos-cashier",
    name: "POS Counter Cashier",
    description: "Fast counter billing, standard discounts, receipts, and walk-in buyers without cost visibility.",
    rolePreset: "BILLING_OPERATOR_POS",
    permissionSlugs: ROLE_DEFAULT_PERMISSIONS.BILLING_OPERATOR_POS,
  },
  {
    id: "field-order-taker",
    name: "Field Order Taker (SFA)",
    description: "Book retailer orders on assigned beats and print challans with wholesale pricing only.",
    rolePreset: "ORDER_TAKER_SFA",
    permissionSlugs: ROLE_DEFAULT_PERMISSIONS.ORDER_TAKER_SFA,
  },
  {
    id: "warehouse-keeper",
    name: "Warehouse & Dispatch Manager",
    description: "Blind GRN stock receiving, FEFO transfers, load sheets, and RMA claim inspection.",
    rolePreset: "WAREHOUSE_MANAGER",
    permissionSlugs: ROLE_DEFAULT_PERMISSIONS.WAREHOUSE_MANAGER,
  },
  {
    id: "branch-accountant",
    name: "Branch Accountant & Khata",
    description: "Daily Roznamcha, party Khata collections, executive KPIs, and audit exports.",
    rolePreset: "FINANCE_CASHIER",
    permissionSlugs: ROLE_DEFAULT_PERMISSIONS.FINANCE_CASHIER,
  },
  {
    id: "delivery-driver",
    name: "Delivery Driver (e-POD)",
    description: "Route delivery confirmation, customer COD collection, and invoice slip printing.",
    rolePreset: "DELIVERY_DRIVER",
    permissionSlugs: ROLE_DEFAULT_PERMISSIONS.DELIVERY_DRIVER,
  },
  {
    id: "hr-access-admin",
    name: "HR & Access Coordinator",
    description: "Manage staff directory, roles, and audit trail strictly without financial or POS access.",
    rolePreset: "OPERATIONS_MANAGER",
    permissionSlugs: ["staff.manage_members", "rbac.manage_users", "audit.view_logs", "account.manage_self"],
  },
] as const;
