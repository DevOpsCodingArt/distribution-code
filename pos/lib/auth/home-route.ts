import { ROUTE_PERMISSIONS } from "@/config/route-permissions";
import type { PersonaRoleType } from "./permissions-catalog";

interface PrimaryRoleRoute {
  path: string;
  permission: string;
}

export const ROLE_PRIMARY_ROUTE: Record<PersonaRoleType, PrimaryRoleRoute> = {
  SAAS_SUPER_ADMIN: { path: "/admin", permission: "admin.manage_tenants" },
  OWNER_CEO: { path: "/dashboard", permission: "dashboard.view_kpi" },
  OPERATIONS_MANAGER: { path: "/pos/orders", permission: "orders.soft_lock" },
  BILLING_OPERATOR_POS: { path: "/pos/counter", permission: "pos.counter_bill" },
  ORDER_TAKER_SFA: { path: "/pos/orders", permission: "orders.soft_lock" },
  VAN_SALESMAN: { path: "/pos/orders", permission: "orders.soft_lock" },
  WAREHOUSE_MANAGER: {
    path: "/warehouse/blind-grn",
    permission: "inventory.blind_grn",
  },
  PROCUREMENT_OFFICER: {
    path: "/warehouse/blind-grn",
    permission: "inventory.blind_grn",
  },
  CLAIMS_INSPECTOR: {
    path: "/warehouse/blind-grn",
    permission: "inventory.blind_grn",
  },
  DELIVERY_DRIVER: { path: "/dispatch", permission: "dispatch.manage_epod" },
  FINANCE_CASHIER: {
    path: "/finance/roznamcha",
    permission: "finance.roznamcha",
  },
  SUPPLIER_PRINCIPAL_REP: {
    path: "/depot/consignment",
    permission: "depot.consignment",
  },
  B2B_RETAILER_BUYER: {
    path: "/portal/b2b",
    permission: "portal.b2b_order",
  },
  B2C_END_USER_BUYER: {
    path: "/portal/shop",
    permission: "portal.b2c_shop",
  },
};

/**
 * Resolves the landing route for a verified session:
 * 1. Primary screen for `roleType` if allowed by effective `permissions`
 * 2. First allowed route in `ROUTE_PERMISSIONS` if primary was overridden away
 * 3. `/unauthorized` fallback (prevents infinite redirect loops)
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

  const firstPermitted = ROUTE_PERMISSIONS.find((rule) =>
    permSet.has(rule.requiredPermission)
  );
  return firstPermitted ? firstPermitted.path : "/unauthorized";
}
