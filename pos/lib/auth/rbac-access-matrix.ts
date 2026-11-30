import type { PersonaRoleType } from "./permissions-catalog";

export type AccessTone = "NONE" | "BASIC" | "WRITE" | "FULL";

export interface AccessDropdownOption {
  id: string;
  label: string;
  tone: AccessTone;
  grants: readonly string[];
}

export interface AccessControlRowDef {
  id: string;
  title: string;
  description: string;
  managedSlugs: readonly string[];
  options: readonly AccessDropdownOption[];
  lockedForB2c?: boolean;
}

export interface AccessSectionDef {
  id: string;
  title: string;
  rows: readonly AccessControlRowDef[];
}

export const STAFF_ACCESS_SECTIONS: readonly AccessSectionDef[] = [
  {
    id: "sales-pos",
    title: "Sales, POS & Dispatch",
    rows: [
      {
        id: "counter-pos",
        title: "Counter POS Billing",
        description: "Operate POS counter, apply bill discounts, or override floor price (MSP).",
        managedSlugs: ["pos.counter_bill", "pos.apply_discount", "pos.override_floor_price"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Billing Only", tone: "BASIC", grants: ["pos.counter_bill", "sales.print_documents"] },
          { id: "WRITE", label: "Billing & Discounts", tone: "WRITE", grants: ["pos.counter_bill", "pos.apply_discount", "sales.print_documents"] },
          { id: "FULL", label: "Full + Floor Override", tone: "FULL", grants: ["pos.counter_bill", "pos.apply_discount", "pos.override_floor_price", "sales.print_documents"] },
        ],
      },
      {
        id: "sales-orders",
        title: "Sales Orders & Soft-Locks",
        description: "Book orders for shops, manage reservations, or preempt field soft-locks.",
        managedSlugs: ["orders.soft_lock", "orders.scope_any_customer", "orders.override_soft_lock"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "WRITE", label: "Book & Manage Orders", tone: "WRITE", grants: ["orders.soft_lock", "orders.scope_any_customer", "sales.print_documents"] },
          { id: "FULL", label: "Full + Preempt Locks", tone: "FULL", grants: ["orders.soft_lock", "orders.scope_any_customer", "orders.override_soft_lock", "sales.print_documents"] },
        ],
      },
      {
        id: "dispatch-fleet",
        title: "Dispatch, Load Sheets & e-POD",
        description: "Confirm deliveries, collect COD drops, or create warehouse load sheets.",
        managedSlugs: ["dispatch.manage_epod", "dispatch.create_load_sheet"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Driver e-POD & COD", tone: "BASIC", grants: ["dispatch.manage_epod", "sales.print_documents"] },
          { id: "FULL", label: "Load Sheets & Dispatch", tone: "FULL", grants: ["dispatch.manage_epod", "dispatch.create_load_sheet", "sales.print_documents"] },
        ],
      },
      {
        id: "print-docs",
        title: "Print Invoices & Thermal Slips",
        description: "Print A4 invoices, delivery challans, 80mm thermal receipts, and load sheets.",
        managedSlugs: ["sales.print_documents"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "WRITE", label: "Allowed", tone: "WRITE", grants: ["sales.print_documents"] },
        ],
      },
    ],
  },
  {
    id: "inventory",
    title: "Inventory & Warehouse",
    rows: [
      {
        id: "manage-stock",
        title: "Catalog, GRN & Stock Transfers",
        description: "Manage products, blind GRN receiving, FEFO transfers, and 3PL depot stock.",
        managedSlugs: ["inventory.blind_grn", "inventory.transfer_stock", "depot.consignment"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Transfers Only", tone: "BASIC", grants: ["inventory.transfer_stock"] },
          { id: "WRITE", label: "Catalog, GRN & Transfers", tone: "WRITE", grants: ["inventory.blind_grn", "inventory.transfer_stock"] },
          { id: "FULL", label: "Full + 3PL Company Depot", tone: "FULL", grants: ["inventory.blind_grn", "inventory.transfer_stock", "depot.consignment"] },
        ],
      },
      {
        id: "claims-rma",
        title: "Returns & Damage Claims (RMA)",
        description: "Inspect damaged/expired returns, quarantine stock, and supplier claims.",
        managedSlugs: ["claims.inspect"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "WRITE", label: "Inspect & Process", tone: "WRITE", grants: ["claims.inspect"] },
        ],
      },
    ],
  },
  {
    id: "customers-pricing",
    title: "Customers & Pricing Privacy",
    rows: [
      {
        id: "manage-customers",
        title: "Manage Customers & Beats",
        description: "Add and manage B2B trade shops, route beats, and direct B2C buyers.",
        managedSlugs: ["customers.manage_b2b", "customers.manage_b2c"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Direct Consumers (B2C)", tone: "BASIC", grants: ["customers.manage_b2c"] },
          { id: "WRITE", label: "B2B Trade & Beats", tone: "WRITE", grants: ["customers.manage_b2b"] },
          { id: "FULL", label: "All B2B & B2C Customers", tone: "FULL", grants: ["customers.manage_b2b", "customers.manage_b2c"] },
        ],
      },
      {
        id: "pricing-visibility",
        title: "Price Tier & Cost Visibility",
        description: "Controls whether staff can view wholesale rates, floor MSP, or landed cost.",
        managedSlugs: ["pricing.view_wholesale", "pricing.view_floor", "pricing.view_cost"],
        options: [
          { id: "NONE", label: "MRP Only (Hidden)", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Wholesale & Retail Rates", tone: "BASIC", grants: ["pricing.view_wholesale"] },
          { id: "WRITE", label: "Wholesale + Floor MSP", tone: "WRITE", grants: ["pricing.view_wholesale", "pricing.view_floor"] },
          { id: "FULL", label: "Full Cost & Profit Margin", tone: "FULL", grants: ["pricing.view_wholesale", "pricing.view_floor", "pricing.view_cost"] },
        ],
      },
    ],
  },
  {
    id: "finance-analytics",
    title: "Finance, Khata & Analytics",
    rows: [
      {
        id: "dashboard-kpi",
        title: "Executive Dashboard & KPIs",
        description: "View branch sales velocity, receivables, and executive KPI summaries.",
        managedSlugs: ["dashboard.view_kpi"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Read Only", tone: "BASIC", grants: ["dashboard.view_kpi"] },
        ],
      },
      {
        id: "party-khata",
        title: "Party Khata & Collections",
        description: "Manage customer/supplier ledgers, payment recoveries, and statements.",
        managedSlugs: ["khata.manage_ledgers"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "WRITE", label: "Read & Write", tone: "WRITE", grants: ["khata.manage_ledgers"] },
        ],
      },
      {
        id: "finance-treasury",
        title: "Roznamcha, Expenses & GL",
        description: "Daily cashbook, expenses, cheque vault, EOD handover, or manual GL journals.",
        managedSlugs: ["finance.roznamcha", "finance.manual_journal"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "WRITE", label: "Roznamcha & EOD", tone: "WRITE", grants: ["finance.roznamcha"] },
          { id: "FULL", label: "Full + Manual GL", tone: "FULL", grants: ["finance.roznamcha", "finance.manual_journal"] },
        ],
      },
    ],
  },
  {
    id: "administration",
    title: "Administration",
    rows: [
      {
        id: "manage-staff",
        title: "Manage Staff",
        description: "Add, edit, and manage team members, branches, beats, and vehicles.",
        managedSlugs: ["staff.manage_members"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "WRITE", label: "Read & Write", tone: "WRITE", grants: ["staff.manage_members"] },
        ],
      },
      {
        id: "manage-rights",
        title: "Access Rights & Approvals",
        description: "Update staff/customer permissions or approve maker-checker requests.",
        managedSlugs: ["rbac.manage_users", "rbac.approve_requests"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Approvals Only", tone: "BASIC", grants: ["rbac.approve_requests"] },
          { id: "WRITE", label: "Manage Rights", tone: "WRITE", grants: ["rbac.manage_users"] },
          { id: "FULL", label: "Rights & Approvals", tone: "FULL", grants: ["rbac.manage_users", "rbac.approve_requests"] },
        ],
      },
      {
        id: "audit-logs",
        title: "Audit Trail & Sessions",
        description: "Inspect immutable activity logs, revoke devices, or export compliance CSV.",
        managedSlugs: ["audit.view_logs", "audit.export_logs"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Read Only", tone: "BASIC", grants: ["audit.view_logs"] },
          { id: "FULL", label: "View & Export", tone: "FULL", grants: ["audit.view_logs", "audit.export_logs"] },
        ],
      },
      {
        id: "company-settings",
        title: "Account & Company Settings",
        description: "Manage own profile, ticker alerts, or full company branding and rules.",
        managedSlugs: ["account.manage_self", "notifications.manage_announcements", "settings.white_label"],
        options: [
          { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
          { id: "BASIC", label: "Own Profile Only", tone: "BASIC", grants: ["account.manage_self"] },
          { id: "WRITE", label: "Profile & Alerts", tone: "WRITE", grants: ["account.manage_self", "notifications.manage_announcements"] },
          { id: "FULL", label: "Full Branding & Rules", tone: "FULL", grants: ["account.manage_self", "notifications.manage_announcements", "settings.white_label"] },
        ],
      },
    ],
  },
] as const;

export function getCustomerAccessSections(roleType: PersonaRoleType): readonly AccessSectionDef[] {
  const isB2c = roleType === "B2C_END_USER_BUYER";
  return [
    {
      id: "portal-ordering",
      title: "Self-Service Portal & Ordering",
      rows: [
        {
          id: "portal-shop",
          title: isB2c ? "B2C Online Storefront" : "B2B Retailer Portal",
          description: isB2c
            ? "Allow buyer to browse catalog, place online orders, and track deliveries."
            : "Allow retailer to place bulk orders, view Khata statements, and submit RMA claims.",
          managedSlugs: isB2c
            ? ["portal.b2c_shop", "orders.scope_self_only"]
            : ["portal.b2b_order", "orders.scope_self_only"],
          options: [
            { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
            {
              id: "WRITE",
              label: isB2c ? "Storefront Active" : "Portal Ordering Active",
              tone: "WRITE",
              grants: isB2c
                ? ["portal.b2c_shop", "orders.scope_self_only"]
                : ["portal.b2b_order", "orders.scope_self_only"],
            },
          ],
        },
        {
          id: "customer-pricing",
          title: "Catalog Pricing Tier",
          description: isB2c
            ? "Direct consumers are strictly locked to MRP pricing (trade rates never exposed)."
            : "Show distributor wholesale/retailer trade rates instead of MRP only.",
          managedSlugs: ["pricing.view_wholesale"],
          lockedForB2c: isB2c,
          options: isB2c
            ? [{ id: "NONE", label: "MRP Only (Locked)", tone: "NONE", grants: [] }]
            : [
                { id: "NONE", label: "MRP Only", tone: "NONE", grants: [] },
                { id: "WRITE", label: "Trade / Wholesale Rates", tone: "WRITE", grants: ["pricing.view_wholesale"] },
              ],
        },
      ],
    },
    {
      id: "portal-account",
      title: "Account & Profile",
      rows: [
        {
          id: "customer-profile",
          title: "Profile & Delivery Addresses",
          description: "Allow customer to update their own profile, password, and delivery addresses.",
          managedSlugs: ["account.manage_self"],
          options: [
            { id: "NONE", label: "No Access", tone: "NONE", grants: [] },
            { id: "WRITE", label: "Read & Write", tone: "WRITE", grants: ["account.manage_self"] },
          ],
        },
      ],
    },
  ];
}

export function resolveRowOptionId(row: AccessControlRowDef, slugSet: ReadonlySet<string>): string {
  // Match highest option whose managed grants are all present in slugSet.
  for (let i = row.options.length - 1; i >= 0; i -= 1) {
    const opt = row.options[i];
    const req = opt.grants.filter((g) => row.managedSlugs.includes(g));
    if (req.length > 0 && req.every((g) => slugSet.has(g))) {
      return opt.id;
    }
  }
  return row.options[0]?.id ?? "NONE";
}

export function applyRowOptionSelection(
  currentSlugs: ReadonlySet<string>,
  row: AccessControlRowDef,
  optionId: string
): Set<string> {
  const next = new Set(currentSlugs);
  for (const slug of row.managedSlugs) {
    next.delete(slug);
  }
  const chosen = row.options.find((o) => o.id === optionId);
  if (chosen) {
    for (const slug of chosen.grants) {
      next.add(slug);
    }
  }
  return next;
}

export const STAFF_QUICK_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  tone: AccessTone;
  slugs: readonly string[];
}> = [
  {
    id: "NONE",
    label: "No Access",
    tone: "NONE",
    slugs: [],
  },
  {
    id: "BASIC",
    label: "Read Only",
    tone: "BASIC",
    slugs: ["dashboard.view_kpi", "pricing.view_wholesale", "audit.view_logs", "account.manage_self"],
  },
  {
    id: "WRITE",
    label: "Read & Write",
    tone: "WRITE",
    slugs: [
      "pos.counter_bill", "pos.apply_discount", "sales.print_documents",
      "orders.soft_lock", "orders.scope_any_customer", "dispatch.manage_epod",
      "inventory.blind_grn", "inventory.transfer_stock", "claims.inspect",
      "customers.manage_b2b", "customers.manage_b2c", "pricing.view_wholesale",
      "khata.manage_ledgers", "finance.roznamcha", "account.manage_self",
    ],
  },
  {
    id: "FULL",
    label: "Full Access",
    tone: "FULL",
    slugs: [
      "dashboard.view_kpi", "pos.counter_bill", "pos.apply_discount", "pos.override_floor_price",
      "sales.print_documents", "orders.soft_lock", "orders.override_soft_lock", "orders.scope_any_customer",
      "inventory.blind_grn", "inventory.transfer_stock", "claims.inspect", "dispatch.create_load_sheet",
      "dispatch.manage_epod", "finance.roznamcha", "finance.manual_journal", "depot.consignment",
      "pricing.view_cost", "pricing.view_floor", "pricing.view_wholesale",
      "customers.manage_b2b", "customers.manage_b2c", "khata.manage_ledgers",
      "staff.manage_members", "rbac.manage_users", "rbac.approve_requests",
      "audit.view_logs", "audit.export_logs", "account.manage_self",
      "settings.white_label", "notifications.manage_announcements",
    ],
  },
];

export function getCustomerQuickPresets(roleType: PersonaRoleType): ReadonlyArray<{
  id: string;
  label: string;
  tone: AccessTone;
  slugs: readonly string[];
}> {
  const isB2c = roleType === "B2C_END_USER_BUYER";
  return [
    { id: "NONE", label: "No Access", tone: "NONE", slugs: [] },
    {
      id: "WRITE",
      label: isB2c ? "Standard Storefront" : "Full B2B Portal",
      tone: "WRITE",
      slugs: isB2c
        ? ["portal.b2c_shop", "orders.scope_self_only", "account.manage_self"]
        : ["portal.b2b_order", "orders.scope_self_only", "pricing.view_wholesale", "account.manage_self"],
    },
  ];
}
