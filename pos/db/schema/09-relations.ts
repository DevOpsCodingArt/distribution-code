import { relations } from "drizzle-orm";
import {
  tenants,
  tenantBrandConfigs,
  tenantBranches,
  brandDivisions,
  tenantNetworkLinks,
  globalUsers,
  tenantMemberships,
} from "./01-tenant-and-network";
import {
  permissions,
  permissionGroups,
  permissionGroupItems,
} from "./02-rbac-and-security";
import {
  products,
  productVariants,
  productUomConversions,
  priceTierRules,
} from "./03-catalog-uom-pricing";
import {
  warehouses,
  warehouseBins,
  inventoryBatches,
  stockBalances,
  stockReservations,
  companyDepotAgreements,
  companyDepotMovements,
} from "./04-warehouse-fefo-depot";
import {
  suppliers,
  purchaseOrders,
  purchaseOrderLines,
  goodsReceiptNotes,
  grnLineItems,
} from "./05-supplier-procurement-grn";
import {
  routeBeats,
  customers,
  salesOrders,
  salesOrderLines,
  salesInvoices,
  dispatchLoadSheets,
} from "./06-customer-schemes-sales";
import {
  customerClaimsRma,
  customerClaimLines,
  supplierClaimDossiers,
  supplierClaimLines,
} from "./07-bidirectional-claims";
import {
  paymentCollections,
  collectionInvoiceAllocations,
  postDatedChequeVault,
  chartOfAccounts,
  journalEntries,
  journalLines,
} from "./08-finance-roznamcha-gl";

// ============================================================================
// DRIZZLE ORM RELATIONAL GRAPH ACROSS ALL 7 ENTERPRISE DOMAINS
// ============================================================================

export const tenantsRelations = relations(tenants, ({ one, many }) => ({
  brandConfig: one(tenantBrandConfigs, {
    fields: [tenants.id],
    references: [tenantBrandConfigs.tenantId],
  }),
  branches: many(tenantBranches),
  brandDivisions: many(brandDivisions),
  memberships: many(tenantMemberships),
  products: many(products),
  warehouses: many(warehouses),
  suppliers: many(suppliers),
  customers: many(customers),
  upstreamLinks: many(tenantNetworkLinks, { relationName: "downstreamTenant" }),
  downstreamLinks: many(tenantNetworkLinks, { relationName: "upstreamTenant" }),
}));

export const tenantBrandConfigsRelations = relations(
  tenantBrandConfigs,
  ({ one }) => ({
    tenant: one(tenants, {
      fields: [tenantBrandConfigs.tenantId],
      references: [tenants.id],
    }),
  })
);

export const globalUsersRelations = relations(globalUsers, ({ many }) => ({
  memberships: many(tenantMemberships),
}));

export const tenantMembershipsRelations = relations(
  tenantMemberships,
  ({ one }) => ({
    tenant: one(tenants, {
      fields: [tenantMemberships.tenantId],
      references: [tenants.id],
    }),
    user: one(globalUsers, {
      fields: [tenantMemberships.globalUserId],
      references: [globalUsers.id],
    }),
    branch: one(tenantBranches, {
      fields: [tenantMemberships.branchId],
      references: [tenantBranches.id],
    }),
    permissionGroup: one(permissionGroups, {
      fields: [tenantMemberships.permissionGroupId],
      references: [permissionGroups.id],
    }),
  })
);

export const permissionGroupsRelations = relations(
  permissionGroups,
  ({ many }) => ({
    items: many(permissionGroupItems),
    memberships: many(tenantMemberships),
  })
);

export const permissionGroupItemsRelations = relations(
  permissionGroupItems,
  ({ one }) => ({
    group: one(permissionGroups, {
      fields: [permissionGroupItems.groupId],
      references: [permissionGroups.id],
    }),
    permission: one(permissions, {
      fields: [permissionGroupItems.permissionId],
      references: [permissions.id],
    }),
  })
);

export const productsRelations = relations(products, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [products.tenantId],
    references: [tenants.id],
  }),
  brandDivision: one(brandDivisions, {
    fields: [products.brandDivisionId],
    references: [brandDivisions.id],
  }),
  variants: many(productVariants),
  uomConversions: many(productUomConversions),
  priceTierRules: many(priceTierRules),
  batches: many(inventoryBatches),
  stockBalances: many(stockBalances),
}));

export const warehousesRelations = relations(warehouses, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [warehouses.tenantId],
    references: [tenants.id],
  }),
  branch: one(tenantBranches, {
    fields: [warehouses.branchId],
    references: [tenantBranches.id],
  }),
  bins: many(warehouseBins),
  stockBalances: many(stockBalances),
}));

export const inventoryBatchesRelations = relations(
  inventoryBatches,
  ({ one, many }) => ({
    product: one(products, {
      fields: [inventoryBatches.productId],
      references: [products.id],
    }),
    stockBalances: many(stockBalances),
  })
);

export const stockBalancesRelations = relations(
  stockBalances,
  ({ one, many }) => ({
    warehouse: one(warehouses, {
      fields: [stockBalances.warehouseId],
      references: [warehouses.id],
    }),
    product: one(products, {
      fields: [stockBalances.productId],
      references: [products.id],
    }),
    batch: one(inventoryBatches, {
      fields: [stockBalances.batchId],
      references: [inventoryBatches.id],
    }),
    reservations: many(stockReservations),
  })
);

export const companyDepotAgreementsRelations = relations(
  companyDepotAgreements,
  ({ many }) => ({
    movements: many(companyDepotMovements),
  })
);

export const purchaseOrdersRelations = relations(
  purchaseOrders,
  ({ one, many }) => ({
    supplier: one(suppliers, {
      fields: [purchaseOrders.supplierId],
      references: [suppliers.id],
    }),
    lines: many(purchaseOrderLines),
    grns: many(goodsReceiptNotes),
  })
);

export const goodsReceiptNotesRelations = relations(
  goodsReceiptNotes,
  ({ one, many }) => ({
    supplier: one(suppliers, {
      fields: [goodsReceiptNotes.supplierId],
      references: [suppliers.id],
    }),
    purchaseOrder: one(purchaseOrders, {
      fields: [goodsReceiptNotes.purchaseOrderId],
      references: [purchaseOrders.id],
    }),
    lines: many(grnLineItems),
  })
);

export const customersRelations = relations(customers, ({ one, many }) => ({
  routeBeat: one(routeBeats, {
    fields: [customers.assignedRouteBeatId],
    references: [routeBeats.id],
  }),
  orders: many(salesOrders),
  invoices: many(salesInvoices),
  claims: many(customerClaimsRma),
  collections: many(paymentCollections),
}));

export const salesOrdersRelations = relations(salesOrders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [salesOrders.customerId],
    references: [customers.id],
  }),
  lines: many(salesOrderLines),
  invoices: many(salesInvoices),
}));

export const salesInvoicesRelations = relations(salesInvoices, ({ one }) => ({
  salesOrder: one(salesOrders, {
    fields: [salesInvoices.salesOrderId],
    references: [salesOrders.id],
  }),
  customer: one(customers, {
    fields: [salesInvoices.customerId],
    references: [customers.id],
  }),
  loadSheet: one(dispatchLoadSheets, {
    fields: [salesInvoices.dispatchLoadSheetId],
    references: [dispatchLoadSheets.id],
  }),
}));

export const customerClaimsRmaRelations = relations(
  customerClaimsRma,
  ({ one, many }) => ({
    customer: one(customers, {
      fields: [customerClaimsRma.customerId],
      references: [customers.id],
    }),
    lines: many(customerClaimLines),
  })
);

export const supplierClaimDossiersRelations = relations(
  supplierClaimDossiers,
  ({ one, many }) => ({
    supplier: one(suppliers, {
      fields: [supplierClaimDossiers.supplierId],
      references: [suppliers.id],
    }),
    lines: many(supplierClaimLines),
  })
);

export const paymentCollectionsRelations = relations(
  paymentCollections,
  ({ one, many }) => ({
    customer: one(customers, {
      fields: [paymentCollections.customerId],
      references: [customers.id],
    }),
    allocations: many(collectionInvoiceAllocations),
    pdcCheque: one(postDatedChequeVault, {
      fields: [paymentCollections.id],
      references: [postDatedChequeVault.collectionId],
    }),
  })
);

export const journalEntriesRelations = relations(
  journalEntries,
  ({ many }) => ({
    lines: many(journalLines),
  })
);

export const journalLinesRelations = relations(journalLines, ({ one }) => ({
  journalEntry: one(journalEntries, {
    fields: [journalLines.journalEntryId],
    references: [journalEntries.id],
  }),
  glAccount: one(chartOfAccounts, {
    fields: [journalLines.glAccountId],
    references: [chartOfAccounts.id],
  }),
}));
