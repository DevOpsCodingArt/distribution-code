import * as schema from "../../../db/schema";

/**
 * Reusable Schema Integrity Verifier (`pos/scripts/reusable/db-verify/verify-schema.ts`)
 * Verifies that all 7 Enterprise Domains + RBAC/Security tables and enums are exported
 * cleanly from `pos/db/schema/index.ts`.
 */
export function verifyDatabaseSchemaExports(): {
  totalExportedKeys: number;
  verifiedTables: string[];
} {
  const requiredTables = [
    "tenants",
    "tenantBrandConfigs",
    "tenantBranches",
    "brandDivisions",
    "tenantNetworkLinks",
    "globalUsers",
    "tenantMemberships",
    "permissions",
    "permissionGroups",
    "permissionGroupItems",
    "userPermissionOverrides",
    "authRefreshTokens",
    "makerCheckerApprovals",
    "immutableAuditLogs",
    "products",
    "productVariants",
    "productUomConversions",
    "priceTierRules",
    "customerSpecialRates",
    "productBundleItems",
    "warehouses",
    "warehouseBins",
    "inventoryBatches",
    "serialNumbers",
    "stockBalances",
    "stockReservations",
    "companyDepotAgreements",
    "companyDepotMovements",
    "suppliers",
    "purchaseOrders",
    "purchaseOrderLines",
    "goodsReceiptNotes",
    "grnLineItems",
    "routeBeats",
    "customers",
    "orderTakerBeatVisits",
    "tradeSchemes",
    "posShiftSessions",
    "salesOrders",
    "salesOrderLines",
    "dispatchLoadSheets",
    "salesInvoices",
    "customerClaimsRma",
    "customerClaimLines",
    "supplierClaimDossiers",
    "supplierClaimLines",
    "paymentCollections",
    "collectionInvoiceAllocations",
    "postDatedChequeVault",
    "salesmanEodHandovers",
    "chartOfAccounts",
    "journalEntries",
    "journalLines",
    "returnableAssetLedgers",
    "salesTargetsAndCommissions",
    "syncOutboxLogs",
    "inAppNotifications",
    "systemAnnouncements",
  ];

  const schemaRecord = schema as Record<string, unknown>;
  const missing = requiredTables.filter((tbl) => !(tbl in schemaRecord));

  if (missing.length > 0) {
    throw new Error(`Missing schema table exports: ${missing.join(", ")}`);
  }

  return {
    totalExportedKeys: Object.keys(schemaRecord).length,
    verifiedTables: requiredTables,
  };
}
