export type ScreenId =
  | "ADMIN"
  | "W-04"
  | "D-01"
  | "D-02"
  | "D-03"
  | "M-03"
  | "D-04"
  | "W-03"
  | "W-02"
  | "B2C";

export interface RoutePermissionRule {
  screenId: ScreenId;
  title: string;
  shortTitle: string;
  shortcutKey: string;
  path: string;
  requiredPermission: string;
  description: string;
}

export const ROUTE_PERMISSIONS: readonly RoutePermissionRule[] = [
  {
    screenId: "ADMIN",
    title: "SaaS Platform Control Center",
    shortTitle: "Super Admin",
    shortcutKey: "F1",
    path: "/admin",
    requiredPermission: "admin.manage_tenants",
    description: "Platform-wide tenant governance, subscriptions, and RBAC control.",
  },
  {
    screenId: "W-04",
    title: "Executive BI Command Center (W-04)",
    shortTitle: "Executive Dashboard (W-04)",
    shortcutKey: "F2",
    path: "/dashboard",
    requiredPermission: "dashboard.view_kpi",
    description: "Owner and executive branch KPIs, cash flow, and live field telemetry.",
  },
  {
    screenId: "D-01",
    title: "Counter Billing & Roznamcha (D-01)",
    shortTitle: "Counter POS (D-01)",
    shortcutKey: "F1",
    path: "/pos/counter",
    requiredPermission: "pos.counter_bill",
    description:
      "High-speed F1-F10 counter invoicing, 3-tier pricing, Floor MSP guard, and FEFO batch deduction.",
  },
  {
    screenId: "D-02",
    title: "Order Desk & Soft-Lock Override (D-02)",
    shortTitle: "Order Desk & Soft-Lock (D-02)",
    shortcutKey: "F2",
    path: "/pos/orders",
    requiredPermission: "orders.soft_lock",
    description:
      "Field order queue, SQL timestamp soft-locks, and Counter Walk-In priority stock preemption.",
  },
  {
    screenId: "D-03",
    title: "Blind GRN & Godown Receiving (D-03)",
    shortTitle: "Blind GRN & Depot (D-03)",
    shortcutKey: "F3",
    path: "/warehouse/blind-grn",
    requiredPermission: "inventory.blind_grn",
    description:
      "Blind physical carton/piece receiving with hidden PO quantities to prevent shrinkage.",
  },
  {
    screenId: "M-03",
    title: "Driver Dispatch & e-POD Console (M-03)",
    shortTitle: "Dispatch & e-POD",
    shortcutKey: "F5",
    path: "/dispatch",
    requiredPermission: "dispatch.manage_epod",
    description: "Route delivery manifest, COD collections, and OTP/signature e-POD.",
  },
  {
    screenId: "D-04",
    title: "Daily Roznamcha, Khata & EOD Handover (D-04)",
    shortTitle: "Roznamcha & Khata (D-04)",
    shortcutKey: "F4",
    path: "/finance/roznamcha",
    requiredPermission: "finance.roznamcha",
    description:
      "Single-screen Cash-In/Cash-Out Roznamcha and Driver EOD cash reconciliation backed by automated double-entry GL.",
  },
  {
    screenId: "W-03",
    title: "Principal Company Depot & Claims (W-03)",
    shortTitle: "Principal Depot Portal (W-03)",
    shortcutKey: "F6",
    path: "/depot/consignment",
    requiredPermission: "depot.consignment",
    description:
      "Dual-ownership stock segregation ('Store for Company' vs Distributor Own) and bidirectional claims.",
  },
  {
    screenId: "W-02",
    title: "B2B Retailer & Wholesaler Portal (W-02 / M-02)",
    shortTitle: "B2B Order Portal",
    shortcutKey: "F7",
    path: "/portal/b2b",
    requiredPermission: "portal.b2b_order",
    description: "Self-service B2B catalog, Multi-Store Switcher, Khata, and claims.",
  },
  {
    screenId: "B2C",
    title: "End-User Storefront (MRP Only)",
    shortTitle: "Online Storefront",
    shortcutKey: "F8",
    path: "/portal/shop",
    requiredPermission: "portal.b2c_shop",
    description: "End-user shopping storefront at strict END_USER_MRP pricing.",
  },
] as const;

export function getRoutePermissionByPath(
  pathname: string
): RoutePermissionRule | undefined {
  return ROUTE_PERMISSIONS.find(
    (rule) => pathname === rule.path || pathname.startsWith(`${rule.path}/`)
  );
}
