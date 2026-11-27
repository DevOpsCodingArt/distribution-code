import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { TenantWorkflowRulesConfig } from "@/db/schema/01-tenant-and-network";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { fromCents, toCents } from "@/lib/core-engine/money";
import { assertSalesWorkspaceAccess, buildSalesPermissions } from "./sales-route-helpers";
import type {
  ActiveShiftDto,
  LoadSheetRowDto,
  SalesOrderRowDto,
  SalesWarehouseDto,
  SalesWorkspacePayload,
  ShopCardDto,
} from "./sales-types";
import { SALES_WORKSPACE_SINGLE_RTT_SQL } from "./sales-workspace-sql";

export type SalesWorkspaceTabScope = "DESK" | "ORDERS" | "ALL";

interface RawShopRow {
  id: string;
  customerCode: string;
  shopOrBuyerName: string;
  ownerContactName: string | null;
  phone: string;
  whatsappPhone: string | null;
  address: string | null;
  channelType: string;
  shopPhotoUrl: string | null;
  lastOrderDate: string | null;
  buyerTier: ShopCardDto["buyerTier"];
  beatId: string | null;
  beatName: string | null;
  beatOrderTakerId: string | null;
  beatDriverId: string | null;
  allowCreditBilling: boolean;
  creditLimitAmount: string;
  creditAgingLimitDays: number;
  maxOpenUnpaidBills: number;
  currentOutstandingBalance: string;
  openUnpaidBillsCount: number;
  overdueBillsCount: number;
  hasChequeBounceLock: boolean;
}

interface RawSalesCtePayload {
  vanWhId: string | null;
  rules: TenantWorkflowRulesConfig | null;
  warehouses: SalesWarehouseDto[];
  beats: Array<{ id: string; beatCode: string; beatName: string }>;
  activeShift: ActiveShiftDto | null;
  kpis: SalesWorkspacePayload["kpis"];
  shops: RawShopRow[];
  drivers: Array<{ id: string; fullName: string }>;
  orders: SalesOrderRowDto[];
  loadSheets: LoadSheetRowDto[];
}

const BI_ZERO = BigInt(0);

export async function getSalesWorkspaceData(
  session: HydratedSessionPayload,
  options: { tab?: SalesWorkspaceTabScope } = {}
): Promise<SalesWorkspacePayload> {
  const basePerms = assertSalesWorkspaceAccess(session);
  const requestedTab = options.tab ?? (basePerms.isDriverOnly ? "ORDERS" : "DESK");
  const incDesk = !basePerms.isDriverOnly && (requestedTab === "DESK" || requestedTab === "ALL");
  const incOrders = requestedTab === "ORDERS" || requestedTab === "ALL";
  const todayIso = new Date().toISOString().slice(0, 10);
  const permSig = Object.values(basePerms).map((v) => (v ? "1" : "0")).join("");

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["sales-workspace", requestedTab, basePerms.isDriverOnly ? session.userId : "staff", permSig, todayIso],
      tags: ["sales", "inventory", "khata"],
      ttlMs: 15_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawSalesCtePayload>(
        session.activeTenantId,
        SALES_WORKSPACE_SINGLE_RTT_SQL,
        {
          userId: session.userId,
          todayIso,
          incDesk,
          incOrders,
          canDeskBill: basePerms.canDeskBill,
          canDispatch: basePerms.canDispatchFleet,
          allFleet: basePerms.canManageAllFleet,
        }
      );

      const perms = buildSalesPermissions(session, raw.vanWhId ?? null);
      const rules = raw.rules;

      const shops: ShopCardDto[] = (raw.shops ?? [])
        .map((c) => {
          const limCents = toCents(c.creditLimitAmount);
          const outCents = toCents(c.currentOutstandingBalance);
          const isAssignedToMe =
            c.beatOrderTakerId === session.userId || c.beatDriverId === session.userId;
          return {
            id: c.id,
            customerCode: c.customerCode,
            shopOrBuyerName: c.shopOrBuyerName,
            ownerContactName: c.ownerContactName,
            phone: c.phone,
            whatsappPhone: c.whatsappPhone,
            address: c.address,
            channelType: c.channelType,
            shopPhotoUrl: c.shopPhotoUrl,
            lastOrderDate: c.lastOrderDate,
            buyerTier: c.buyerTier,
            beatId: c.beatId,
            beatName: c.beatName,
            allowCreditBilling: c.allowCreditBilling,
            creditLimitAmount: c.creditLimitAmount,
            creditAgingLimitDays: c.creditAgingLimitDays,
            maxOpenUnpaidBills: c.maxOpenUnpaidBills,
            currentOutstandingBalance: c.currentOutstandingBalance,
            availableCreditRs: fromCents(limCents > outCents ? limCents - outCents : BI_ZERO),
            openUnpaidBillsCount: c.openUnpaidBillsCount,
            overdueBillsCount: c.overdueBillsCount,
            hasChequeBounceLock: c.hasChequeBounceLock,
            isAssignedToMe,
          };
        })
        .sort(
          (a, b) =>
            Number(b.isAssignedToMe) - Number(a.isAssignedToMe) ||
            a.shopOrBuyerName.localeCompare(b.shopOrBuyerName)
        );

      return {
        permissions: perms,
        workflowRules: {
          strictFefoEnabled: rules?.strictFefoEnabled ?? true,
          allowNegativeStockBilling: rules?.allowNegativeStockBilling ?? false,
          softLockExpiryMinutes: rules?.softLockExpiryMinutes ?? 240,
          creditLimitHardBlock: rules?.creditLimitHardBlock ?? false,
        },
        kpis: raw.kpis,
        activeShift: raw.activeShift ?? null,
        warehouses: raw.warehouses ?? [],
        beats: raw.beats ?? [],
        drivers: raw.drivers ?? [],
        shops,
        orders: raw.orders ?? [],
        loadSheets: raw.loadSheets ?? [],
      };
    }
  );
}
