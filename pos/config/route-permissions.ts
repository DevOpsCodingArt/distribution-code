export type ScreenId =
  | "D-01"
  | "D-02"
  | "D-03"
  | "D-04"
  | "W-03";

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
    screenId: "D-01",
    title: "Counter Billing & Roznamcha (D-01 / D-04)",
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
] as const;

export function getRoutePermissionByPath(
  pathname: string
): RoutePermissionRule | undefined {
  return ROUTE_PERMISSIONS.find((rule) => pathname.startsWith(rule.path));
}
