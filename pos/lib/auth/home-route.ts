import { ROUTE_PERMISSIONS, hasRoutePermission } from "@/config/route-permissions";
import type { PersonaRoleType } from "./permissions-catalog";

interface PrimaryRoleRoute {
  path: string;
  permission: string;
}

export const ROLE_PRIMARY_ROUTE: Record<
  PersonaRoleType,
  PrimaryRoleRoute | null
> = {
  SAAS_SUPER_ADMIN: { path: "/admin", permission: "admin.manage_tenants" },
  OWNER_CEO: { path: "/company", permission: "dashboard.view_kpi" },
  OPERATIONS_MANAGER: { path: "/company", permission: "dashboard.view_kpi" },
  BILLING_OPERATOR_POS: { path: "/company/pos", permission: "pos.counter_bill" },
  ORDER_TAKER_SFA: { path: "/company/orders", permission: "orders.soft_lock" },
  VAN_SALESMAN: { path: "/company/orders", permission: "orders.soft_lock" },
  WAREHOUSE_MANAGER: {
    path: "/company/inventory",
    permission: "inventory.blind_grn",
  },
  PROCUREMENT_OFFICER: {
    path: "/company/inventory",
    permission: "inventory.blind_grn",
  },
  CLAIMS_INSPECTOR: {
    path: "/company/inventory",
    permission: "inventory.blind_grn",
  },
  DELIVERY_DRIVER: {
    path: "/company/dispatch",
    permission: "dispatch.manage_epod",
  },
  FINANCE_CASHIER: {
    path: "/company/khata",
    permission: "finance.roznamcha",
  },
  B2B_RETAILER_BUYER: {
    path: "/portal",
    permission: "portal.b2b_order",
  },
  B2C_END_USER_BUYER: {
    path: "/portal",
    permission: "portal.b2c_shop",
  },
  // Supplier/Principal portal deferred for Distributor-first v1
  SUPPLIER_PRINCIPAL_REP: null,
};

/**
 * Resolves the landing route for a verified session:
 * 1. Primary UI route for `roleType` if permitted
 * 2. First allowed route in `ROUTE_PERMISSIONS` if primary was overridden away
 * 3. `/unauthorized` fallback (prevents redirect loops)
 */
export function resolveHomeRouteForSession(
  roleType: PersonaRoleType,
  permissions: readonly string[]
): string {
  const permSet = new Set(permissions);
  const primary = ROLE_PRIMARY_ROUTE[roleType];

  if (primary && permSet.has(primary.permission)) {
    return primary.path;
  }

  if (roleType === "SUPPLIER_PRINCIPAL_REP") {
    return "/unauthorized";
  }

  const firstPermitted = ROUTE_PERMISSIONS.find((rule) =>
    hasRoutePermission(rule, permissions)
  );
  return firstPermitted ? firstPermitted.path : "/unauthorized";
}
