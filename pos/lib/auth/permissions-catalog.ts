import type { personaRoleTypeEnum } from "@/db/schema/00-enums";

export type PersonaRoleType = (typeof personaRoleTypeEnum.enumValues)[number];

export interface PermissionCatalogEntry {
  slug: string;
  moduleName: string;
  actionName: string;
  description: string;
  isSensitiveFinancialOrCost: boolean;
}

/**
 * Standardized 2-part `module.action` permission catalog (`AGENTS.md §5.5`).
 */
export const PERMISSION_CATALOG: readonly PermissionCatalogEntry[] = [
  {
    slug: "admin.manage_tenants",
    moduleName: "admin",
    actionName: "manage_tenants",
    description: "Access SaaS Super Admin tenant governance and onboarding control.",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "dashboard.view_kpi",
    moduleName: "dashboard",
    actionName: "view_kpi",
    description: "View Executive BI Command Center and branch KPI overview (W-04).",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "pos.counter_bill",
    moduleName: "pos",
    actionName: "counter_bill",
    description: "Operate Hybrid Counter POS billing terminal (D-01).",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "pos.override_floor_price",
    moduleName: "pos",
    actionName: "override_floor_price",
    description: "Approve floor MSP bargaining overrides at POS counter.",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "orders.soft_lock",
    moduleName: "orders",
    actionName: "soft_lock",
    description: "Access Omnichannel Order Desk and manage soft-locked orders (D-02).",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "orders.override_soft_lock",
    moduleName: "orders",
    actionName: "override_soft_lock",
    description: "Preempt field soft-locks in favor of walk-in counter billing.",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "orders.scope_any_customer",
    moduleName: "orders",
    actionName: "scope_any_customer",
    description: "Create and view orders on behalf of any assigned customer/retailer.",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "orders.scope_self_only",
    moduleName: "orders",
    actionName: "scope_self_only",
    description: "Restrict ordering strictly to the user's own linkedCustomerId.",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "inventory.blind_grn",
    moduleName: "inventory",
    actionName: "blind_grn",
    description: "Access Blind GRN and warehouse stock receiving console (D-03).",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "claims.inspect",
    moduleName: "claims",
    actionName: "inspect",
    description: "Inspect customer RMA returns, quarantine stock, and supplier claims.",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "dispatch.manage_epod",
    moduleName: "dispatch",
    actionName: "manage_epod",
    description: "Access delivery route manifest, COD drops, and e-POD workflows (M-03).",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "finance.roznamcha",
    moduleName: "finance",
    actionName: "roznamcha",
    description: "Access Daily Roznamcha, Party Khata, and EOD cashier handover (D-04).",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "depot.consignment",
    moduleName: "depot",
    actionName: "consignment",
    description: "Access Principal Company Depot & 3PL Consignment portal (W-03).",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "portal.b2b_order",
    moduleName: "portal",
    actionName: "b2b_order",
    description: "Access B2B Retailer Self-Service portal & bulk order pad (W-02 / M-02).",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "portal.b2c_shop",
    moduleName: "portal",
    actionName: "b2c_shop",
    description: "Access B2C End-User storefront at strict END_USER_MRP pricing.",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "pricing.view_cost",
    moduleName: "pricing",
    actionName: "view_cost",
    description: "View supplier landed cost and profit margins.",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "pricing.view_floor",
    moduleName: "pricing",
    actionName: "view_floor",
    description: "View minimum selling floor prices (MSP).",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "pricing.view_wholesale",
    moduleName: "pricing",
    actionName: "view_wholesale",
    description: "View Tier 1 Wholesaler and Tier 2 Retailer rates.",
    isSensitiveFinancialOrCost: false,
  },
  {
    slug: "rbac.manage_users",
    moduleName: "rbac",
    actionName: "manage_users",
    description: "Manage staff users, permission groups, and per-user overrides.",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "settings.white_label",
    moduleName: "settings",
    actionName: "white_label",
    description: "Configure White-Label Branding & Tenant Business Rules (W-01).",
    isSensitiveFinancialOrCost: true,
  },
  {
    slug: "notifications.manage_announcements",
    moduleName: "notifications",
    actionName: "manage_announcements",
    description: "Publish and manage scrolling maintenance and urgent ticker messages.",
    isSensitiveFinancialOrCost: false,
  },
] as const;

export const ROLE_DEFAULT_PERMISSIONS: Record<
  PersonaRoleType,
  readonly string[]
> = {
  SAAS_SUPER_ADMIN: PERMISSION_CATALOG.map((p) => p.slug).filter(
    (s) => s !== "orders.scope_self_only"
  ),
  OWNER_CEO: PERMISSION_CATALOG.map((p) => p.slug).filter(
    (s) => s !== "admin.manage_tenants" && s !== "orders.scope_self_only"
  ),
  OPERATIONS_MANAGER: [
    "dashboard.view_kpi",
    "orders.soft_lock",
    "orders.override_soft_lock",
    "orders.scope_any_customer",
    "pos.counter_bill",
    "pos.override_floor_price",
    "inventory.blind_grn",
    "claims.inspect",
    "dispatch.manage_epod",
    "finance.roznamcha",
    "depot.consignment",
    "pricing.view_cost",
    "pricing.view_floor",
    "pricing.view_wholesale",
    "rbac.manage_users",
    "settings.white_label",
    "notifications.manage_announcements",
  ],
  BILLING_OPERATOR_POS: [
    "pos.counter_bill",
    "orders.soft_lock",
    "orders.scope_any_customer",
    "pricing.view_floor",
    "pricing.view_wholesale",
  ],
  PROCUREMENT_OFFICER: [
    "inventory.blind_grn",
    "claims.inspect",
    "depot.consignment",
    "pricing.view_cost",
    "pricing.view_wholesale",
  ],
  WAREHOUSE_MANAGER: [
    "inventory.blind_grn",
    "claims.inspect",
    "orders.soft_lock",
    "dispatch.manage_epod",
  ],
  ORDER_TAKER_SFA: [
    "orders.soft_lock",
    "orders.scope_any_customer",
    "pricing.view_wholesale",
  ],
  VAN_SALESMAN: [
    "orders.soft_lock",
    "orders.scope_any_customer",
    "pos.counter_bill",
    "dispatch.manage_epod",
    "pricing.view_wholesale",
  ],
  DELIVERY_DRIVER: ["dispatch.manage_epod"],
  CLAIMS_INSPECTOR: ["claims.inspect", "inventory.blind_grn", "pricing.view_wholesale"],
  FINANCE_CASHIER: ["finance.roznamcha", "dashboard.view_kpi", "pricing.view_wholesale"],
  B2B_RETAILER_BUYER: [
    "portal.b2b_order",
    "orders.scope_self_only",
    "pricing.view_wholesale",
  ],
  B2C_END_USER_BUYER: ["portal.b2c_shop", "orders.scope_self_only"],
  SUPPLIER_PRINCIPAL_REP: ["depot.consignment"],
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
    description: "Counter billing (D-01), floor pricing view, and customer order lookup.",
    permissions: ROLE_DEFAULT_PERMISSIONS.BILLING_OPERATOR_POS,
  },
  {
    groupName: "Field Order Taker (Any Customer)",
    description: "Allows creating orders on behalf of any assigned customer.",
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
