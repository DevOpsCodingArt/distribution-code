// ============================================================================
// MASTER DRIZZLE ORM SCHEMA BARREL EXPORT & INFERRED TYPES (`$inferSelect` / `$inferInsert`)
// ============================================================================

export * from "./00-enums";
export * from "./01-tenant-and-network";
export * from "./02-rbac-and-security";
export * from "./03-catalog-uom-pricing";
export * from "./04-warehouse-fefo-depot";
export * from "./05-supplier-procurement-grn";
export * from "./06-customer-schemes-sales";
export * from "./07-bidirectional-claims";
export * from "./08-finance-roznamcha-gl";
export * from "./09-relations";
export * from "./10-notifications-announcements";
export * from "./11-portal-cart";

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
  userPermissionOverrides,
  authRefreshTokens,
  makerCheckerApprovals,
  immutableAuditLogs,
} from "./02-rbac-and-security";
import {
  products,
  productVariants,
  productUomConversions,
  priceTierRules,
  customerSpecialRates,
  productBundleItems,
} from "./03-catalog-uom-pricing";
import {
  warehouses,
  warehouseBins,
  inventoryBatches,
  serialNumbers,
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
  orderTakerBeatVisits,
  tradeSchemes,
  posShiftSessions,
  salesOrders,
  salesOrderLines,
  dispatchLoadSheets,
  salesInvoices,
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
  salesmanEodHandovers,
  chartOfAccounts,
  journalEntries,
  journalLines,
  returnableAssetLedgers,
  salesTargetsAndCommissions,
  syncOutboxLogs,
} from "./08-finance-roznamcha-gl";
import {
  inAppNotifications,
  systemAnnouncements,
} from "./10-notifications-announcements";
import { portalCartItems } from "./11-portal-cart";

// Domain 1 Types
export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;
export type TenantBrandConfig = typeof tenantBrandConfigs.$inferSelect;
export type NewTenantBrandConfig = typeof tenantBrandConfigs.$inferInsert;
export type TenantBranch = typeof tenantBranches.$inferSelect;
export type NewTenantBranch = typeof tenantBranches.$inferInsert;
export type BrandDivision = typeof brandDivisions.$inferSelect;
export type NewBrandDivision = typeof brandDivisions.$inferInsert;
export type TenantNetworkLink = typeof tenantNetworkLinks.$inferSelect;
export type NewTenantNetworkLink = typeof tenantNetworkLinks.$inferInsert;
export type GlobalUser = typeof globalUsers.$inferSelect;
export type NewGlobalUser = typeof globalUsers.$inferInsert;
export type TenantMembership = typeof tenantMemberships.$inferSelect;
export type NewTenantMembership = typeof tenantMemberships.$inferInsert;

// Domain 1B (RBAC & Security) Types
export type Permission = typeof permissions.$inferSelect;
export type PermissionGroup = typeof permissionGroups.$inferSelect;
export type PermissionGroupItem = typeof permissionGroupItems.$inferSelect;
export type UserPermissionOverride =
  typeof userPermissionOverrides.$inferSelect;
export type AuthRefreshToken = typeof authRefreshTokens.$inferSelect;
export type MakerCheckerApproval = typeof makerCheckerApprovals.$inferSelect;
export type NewMakerCheckerApproval = typeof makerCheckerApprovals.$inferInsert;
export type ImmutableAuditLog = typeof immutableAuditLogs.$inferSelect;
export type NewImmutableAuditLog = typeof immutableAuditLogs.$inferInsert;

// Domain 2 (Catalog, UOM & Pricing) Types
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductVariant = typeof productVariants.$inferSelect;
export type ProductUomConversion = typeof productUomConversions.$inferSelect;
export type NewProductUomConversion = typeof productUomConversions.$inferInsert;
export type PriceTierRule = typeof priceTierRules.$inferSelect;
export type NewPriceTierRule = typeof priceTierRules.$inferInsert;
export type CustomerSpecialRate = typeof customerSpecialRates.$inferSelect;
export type ProductBundleItem = typeof productBundleItems.$inferSelect;

// Domain 3 (Warehouse, FEFO, Soft-Locks & Company Depot) Types
export type Warehouse = typeof warehouses.$inferSelect;
export type NewWarehouse = typeof warehouses.$inferInsert;
export type WarehouseBin = typeof warehouseBins.$inferSelect;
export type InventoryBatch = typeof inventoryBatches.$inferSelect;
export type NewInventoryBatch = typeof inventoryBatches.$inferInsert;
export type SerialNumber = typeof serialNumbers.$inferSelect;
export type StockBalance = typeof stockBalances.$inferSelect;
export type NewStockBalance = typeof stockBalances.$inferInsert;
export type StockReservation = typeof stockReservations.$inferSelect;
export type NewStockReservation = typeof stockReservations.$inferInsert;
export type CompanyDepotAgreement = typeof companyDepotAgreements.$inferSelect;
export type CompanyDepotMovement = typeof companyDepotMovements.$inferSelect;
export type NewCompanyDepotMovement = typeof companyDepotMovements.$inferInsert;

// Domain 4 (Suppliers, PO & Blind GRN) Types
export type Supplier = typeof suppliers.$inferSelect;
export type NewSupplier = typeof suppliers.$inferInsert;
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;
export type NewPurchaseOrder = typeof purchaseOrders.$inferInsert;
export type PurchaseOrderLine = typeof purchaseOrderLines.$inferSelect;
export type GoodsReceiptNote = typeof goodsReceiptNotes.$inferSelect;
export type NewGoodsReceiptNote = typeof goodsReceiptNotes.$inferInsert;
export type GrnLineItem = typeof grnLineItems.$inferSelect;
export type NewGrnLineItem = typeof grnLineItems.$inferInsert;

// Domain 5 (Customers, Beats, POS Shifts, Schemes, Orders & Invoices) Types
export type RouteBeat = typeof routeBeats.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;
export type OrderTakerBeatVisit = typeof orderTakerBeatVisits.$inferSelect;
export type TradeScheme = typeof tradeSchemes.$inferSelect;
export type NewTradeScheme = typeof tradeSchemes.$inferInsert;
export type PosShiftSession = typeof posShiftSessions.$inferSelect;
export type SalesOrder = typeof salesOrders.$inferSelect;
export type NewSalesOrder = typeof salesOrders.$inferInsert;
export type SalesOrderLine = typeof salesOrderLines.$inferSelect;
export type NewSalesOrderLine = typeof salesOrderLines.$inferInsert;
export type DispatchLoadSheet = typeof dispatchLoadSheets.$inferSelect;
export type SalesInvoice = typeof salesInvoices.$inferSelect;
export type NewSalesInvoice = typeof salesInvoices.$inferInsert;

// Domain 6 (Bidirectional Stock Claims) Types
export type CustomerClaimRma = typeof customerClaimsRma.$inferSelect;
export type NewCustomerClaimRma = typeof customerClaimsRma.$inferInsert;
export type CustomerClaimLine = typeof customerClaimLines.$inferSelect;
export type NewCustomerClaimLine = typeof customerClaimLines.$inferInsert;
export type SupplierClaimDossier = typeof supplierClaimDossiers.$inferSelect;
export type NewSupplierClaimDossier = typeof supplierClaimDossiers.$inferInsert;
export type SupplierClaimLine = typeof supplierClaimLines.$inferSelect;

// Domain 7 (Roznamcha, Khata, PDC Vault, Double-Entry GL & Empties) Types
export type PaymentCollection = typeof paymentCollections.$inferSelect;
export type NewPaymentCollection = typeof paymentCollections.$inferInsert;
export type CollectionInvoiceAllocation =
  typeof collectionInvoiceAllocations.$inferSelect;
export type PostDatedCheque = typeof postDatedChequeVault.$inferSelect;
export type SalesmanEodHandover = typeof salesmanEodHandovers.$inferSelect;
export type ChartOfAccount = typeof chartOfAccounts.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type NewJournalEntry = typeof journalEntries.$inferInsert;
export type JournalLine = typeof journalLines.$inferSelect;
export type NewJournalLine = typeof journalLines.$inferInsert;
export type ReturnableAssetLedger = typeof returnableAssetLedgers.$inferSelect;
export type SalesTargetAndCommission =
  typeof salesTargetsAndCommissions.$inferSelect;
export type SyncOutboxLog = typeof syncOutboxLogs.$inferSelect;

// Domain 8 (In-App Notifications & Ticker Announcements) Types
export type InAppNotification = typeof inAppNotifications.$inferSelect;
export type NewInAppNotification = typeof inAppNotifications.$inferInsert;
export type SystemAnnouncement = typeof systemAnnouncements.$inferSelect;
export type NewSystemAnnouncement = typeof systemAnnouncements.$inferInsert;

// Domain 9 (Customer Self-Service Portal Cart) Types
export type PortalCartItem = typeof portalCartItems.$inferSelect;
export type NewPortalCartItem = typeof portalCartItems.$inferInsert;
