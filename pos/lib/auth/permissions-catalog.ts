import type { personaRoleTypeEnum } from "@/db/schema/00-enums";

export type PersonaRoleType = (typeof personaRoleTypeEnum.enumValues)[number];

export interface PermissionCatalogEntry {
  slug: string;
  moduleName: string;
  actionName: string;
  description: string;
  isSensitiveFinancialOrCost: boolean;
}

const p = (
  slug: string,
  description: string,
  isSensitiveFinancialOrCost = false
): PermissionCatalogEntry => {
  const [moduleName, actionName] = slug.split(".");
  return { slug, moduleName, actionName, description, isSensitiveFinancialOrCost };
};

/**
 * Standardized 2-part `module.action` permission catalog (`AGENTS.md §5.5`).
 */
export const PERMISSION_CATALOG: readonly PermissionCatalogEntry[] = [
  p("admin.manage_tenants", "Access SaaS Super Admin tenant governance and onboarding control.", true),
  p("dashboard.view_kpi", "View Executive BI Command Center and branch KPI overview (W-04).", true),
  p("pos.counter_bill", "Operate Hybrid Counter POS billing terminal (D-01)."),
  p("pos.apply_discount", "Apply individual item or total bill discounts at POS counter.", true),
  p("pos.override_floor_price", "Approve floor MSP bargaining overrides at POS counter.", true),
  p("sales.print_documents", "Print A4 orders, delivery challans, 80mm thermal slips, and load sheets."),
  p("orders.soft_lock", "Access Omnichannel Order Desk and manage soft-locked orders (D-02)."),
  p("orders.override_soft_lock", "Preempt field soft-locks in favor of walk-in counter billing."),
  p("orders.scope_any_customer", "Create and view orders on behalf of any assigned customer/retailer."),
  p("orders.scope_self_only", "Restrict ordering strictly to the user's own linkedCustomerId."),
  p("inventory.blind_grn", "Access Blind GRN and warehouse stock receiving console (D-03)."),
  p("inventory.transfer_stock", "Execute FEFO inter-warehouse and van stock transfers."),
  p("claims.inspect", "Inspect customer RMA returns, quarantine stock, and supplier claims."),
  p("dispatch.create_load_sheet", "Create route load sheets and authorize warehouse gate dispatch."),
  p("dispatch.manage_epod", "Access delivery route manifest, COD drops, and e-POD workflows (M-03)."),
  p("finance.roznamcha", "Access Daily Roznamcha, Party Khata, and EOD cashier handover (D-04).", true),
  p("finance.manual_journal", "Post manual General Ledger adjustment vouchers and inspect trial balance.", true),
  p("depot.consignment", "Access Principal Company Depot & 3PL Consignment portal (W-03).", true),
  p("portal.b2b_order", "Access B2B Retailer Self-Service portal & bulk order pad (W-02 / M-02)."),
  p("portal.b2c_shop", "Access B2C End-User storefront at strict END_USER_MRP pricing."),
  p("pricing.view_cost", "View supplier landed cost and profit margins.", true),
  p("pricing.view_floor", "View minimum selling floor prices (MSP).", true),
  p("pricing.view_wholesale", "View Tier 1 Wholesaler and Tier 2 Retailer rates."),
  p("customers.manage_b2b", "Add and manage Retailers, Wholesalers, Sub-Distributors, and Route Beats."),
  p("customers.manage_b2c", "Add and manage B2C End Users (END_USER_MRP / VIP_MEMBER)."),
  p("khata.manage_ledgers", "Manage customer/supplier Khata ledgers, collections, and statements.", true),
  p("staff.manage_members", "Add and manage staff members (Order Taker, Delivery Person, Cashier, etc.).", true),
  p("rbac.manage_users", "Manage staff users, permission groups, and per-user overrides.", true),
  p("rbac.approve_requests", "Approve or reject maker-checker credit, floor, and stock override requests.", true),
  p("audit.view_logs", "Inspect immutable activity logs and active security sessions.", true),
  p("audit.export_logs", "Export immutable audit trails to CSV/JSON for compliance review.", true),
  p("account.manage_self", "Manage own user profile, password, and active branch context."),
  p("settings.white_label", "Configure White-Label Branding & Tenant Business Rules (W-01).", true),
  p("notifications.manage_announcements", "Publish and manage scrolling maintenance and urgent ticker messages."),
] as const;

export const ROLE_DEFAULT_PERMISSIONS: Record<PersonaRoleType, readonly string[]> = {
  SAAS_SUPER_ADMIN: PERMISSION_CATALOG.map((item) => item.slug).filter((s) => s !== "orders.scope_self_only"),
  OWNER_CEO: PERMISSION_CATALOG.map((item) => item.slug).filter(
    (s) => s !== "admin.manage_tenants" && s !== "orders.scope_self_only"
  ),
  OPERATIONS_MANAGER: [
    "dashboard.view_kpi",
    "orders.soft_lock",
    "orders.override_soft_lock",
    "orders.scope_any_customer",
    "pos.counter_bill",
    "pos.apply_discount",
    "pos.override_floor_price",
    "sales.print_documents",
    "inventory.blind_grn",
    "inventory.transfer_stock",
    "claims.inspect",
    "dispatch.create_load_sheet",
    "dispatch.manage_epod",
    "finance.roznamcha",
    "finance.manual_journal",
    "depot.consignment",
    "pricing.view_cost",
    "pricing.view_floor",
    "pricing.view_wholesale",
    "customers.manage_b2b",
    "customers.manage_b2c",
    "khata.manage_ledgers",
    "staff.manage_members",
    "rbac.manage_users",
    "rbac.approve_requests",
    "audit.view_logs",
    "audit.export_logs",
    "account.manage_self",
    "settings.white_label",
    "notifications.manage_announcements",
  ],
  BILLING_OPERATOR_POS: [
    "pos.counter_bill",
    "pos.apply_discount",
    "sales.print_documents",
    "orders.soft_lock",
    "orders.scope_any_customer",
    "customers.manage_b2c",
    "pricing.view_floor",
    "pricing.view_wholesale",
    "account.manage_self",
  ],
  PROCUREMENT_OFFICER: [
    "inventory.blind_grn",
    "inventory.transfer_stock",
    "claims.inspect",
    "depot.consignment",
    "pricing.view_cost",
    "pricing.view_wholesale",
    "account.manage_self",
  ],
  WAREHOUSE_MANAGER: [
    "inventory.blind_grn",
    "inventory.transfer_stock",
    "claims.inspect",
    "orders.soft_lock",
    "sales.print_documents",
    "dispatch.create_load_sheet",
    "dispatch.manage_epod",
    "account.manage_self",
  ],
  ORDER_TAKER_SFA: [
    "orders.soft_lock",
    "orders.scope_any_customer",
    "sales.print_documents",
    "customers.manage_b2b",
    "customers.manage_b2c",
    "pricing.view_wholesale",
    "account.manage_self",
  ],
  VAN_SALESMAN: [
    "orders.soft_lock",
    "orders.scope_any_customer",
    "pos.counter_bill",
    "pos.apply_discount",
    "sales.print_documents",
    "customers.manage_b2b",
    "customers.manage_b2c",
    "khata.manage_ledgers",
    "dispatch.manage_epod",
    "pricing.view_wholesale",
    "account.manage_self",
  ],
  DELIVERY_DRIVER: ["dispatch.manage_epod", "sales.print_documents", "khata.manage_ledgers", "account.manage_self"],
  CLAIMS_INSPECTOR: ["claims.inspect", "inventory.blind_grn", "pricing.view_wholesale", "account.manage_self"],
  FINANCE_CASHIER: [
    "finance.roznamcha",
    "finance.manual_journal",
    "khata.manage_ledgers",
    "dashboard.view_kpi",
    "pricing.view_wholesale",
    "audit.export_logs",
    "account.manage_self",
  ],
  B2B_RETAILER_BUYER: [
    "portal.b2b_order",
    "orders.scope_self_only",
    "pricing.view_wholesale",
    "account.manage_self",
  ],
  B2C_END_USER_BUYER: ["portal.b2c_shop", "orders.scope_self_only", "account.manage_self"],
  SUPPLIER_PRINCIPAL_REP: ["depot.consignment", "account.manage_self"],
};

export interface DefaultPermissionGroupDef {
  groupName: string;
  description: string;
  permissions: readonly string[];
}

export const DEFAULT_PERMISSION_GROUPS: readonly DefaultPermissionGroupDef[] = [
  {
    groupName: "Owner Full Access",
    description: "Complete tenant operations, finance, RBAC, and branding rights.",
    permissions: ROLE_DEFAULT_PERMISSIONS.OWNER_CEO,
  },
  {
    groupName: "POS Counter Billing",
    description: "Counter billing (D-01), discounts, receipt printing, and customer order lookup.",
    permissions: ROLE_DEFAULT_PERMISSIONS.BILLING_OPERATOR_POS,
  },
  {
    groupName: "Field Order Taker (Any Customer)",
    description: "Allows creating orders and printing challans on behalf of assigned customers.",
    permissions: ROLE_DEFAULT_PERMISSIONS.ORDER_TAKER_SFA,
  },
  {
    groupName: "B2B Self-Order Buyer (Self Only)",
    description: "Restricts ordering strictly to the buyer's linked customer account.",
    permissions: ROLE_DEFAULT_PERMISSIONS.B2B_RETAILER_BUYER,
  },
  {
    groupName: "B2C End-User Shopper (MRP Only)",
    description: "Self-service B2C storefront with strict END_USER_MRP price privacy.",
    permissions: ROLE_DEFAULT_PERMISSIONS.B2C_END_USER_BUYER,
  },
];
