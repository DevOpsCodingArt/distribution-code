export const ORDER_TAKER_ELIGIBLE_ROLES = new Set<string>([
  "ORDER_TAKER_SFA",
  "VAN_SALESMAN",
  "OPERATIONS_MANAGER",
  "OWNER_CEO",
]);

export const DRIVER_ELIGIBLE_ROLES = new Set<string>([
  "DELIVERY_DRIVER",
  "VAN_SALESMAN",
  "OPERATIONS_MANAGER",
  "OWNER_CEO",
]);

export function isEligibleOrderTakerRole(roleType: string): boolean {
  return ORDER_TAKER_ELIGIBLE_ROLES.has(roleType);
}

export function isEligibleDriverRole(roleType: string): boolean {
  return DRIVER_ELIGIBLE_ROLES.has(roleType);
}
