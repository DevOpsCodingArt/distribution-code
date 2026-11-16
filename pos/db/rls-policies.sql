-- ============================================================================
-- ENTERPRISE DISTRIBUTION & HYBRID POS SAAS — POSTGRESQL ROW-LEVEL SECURITY (RLS)
-- Enforces strict Multi-Tenant data isolation (`app.current_tenant_id`) across
-- all 38 tenant-scoped tables, plus Controlled Partner Visibility via `tenant_network_links`.
-- ============================================================================

CREATE OR REPLACE FUNCTION current_tenant_uuid() RETURNS uuid AS $$
  SELECT NULLIF(current_setting('app.current_tenant_id', true), '')::uuid;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION current_user_uuid() RETURNS uuid AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$ LANGUAGE sql STABLE;

-- Enable RLS across all tenant-scoped tables
DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'tenant_brand_configs',
    'tenant_branches',
    'brand_divisions',
    'tenant_memberships',
    'permission_groups',
    'permission_group_items',
    'user_permission_overrides',
    'maker_checker_approvals',
    'immutable_audit_logs',
    'products',
    'product_variants',
    'product_uom_conversions',
    'price_tier_rules',
    'customer_special_rates',
    'product_bundle_items',
    'warehouses',
    'warehouse_bins',
    'inventory_batches',
    'serial_numbers',
    'stock_balances',
    'stock_reservations',
    'company_depot_agreements',
    'company_depot_movements',
    'suppliers',
    'purchase_orders',
    'purchase_order_lines',
    'goods_receipt_notes',
    'grn_line_items',
    'route_beats',
    'customers',
    'order_taker_beat_visits',
    'trade_schemes',
    'pos_shift_sessions',
    'sales_orders',
    'sales_order_lines',
    'dispatch_load_sheets',
    'sales_invoices',
    'customer_claims_rma',
    'customer_claim_lines',
    'supplier_claim_dossiers',
    'supplier_claim_lines',
    'payment_collections',
    'collection_invoice_allocations',
    'post_dated_cheque_vault',
    'salesman_eod_handovers',
    'chart_of_accounts',
    'journal_entries',
    'journal_lines',
    'returnable_asset_ledgers',
    'sales_targets_and_commissions',
    'sync_outbox_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I FOR ALL USING (tenant_id = current_tenant_uuid()) WITH CHECK (tenant_id = current_tenant_uuid());',
      tbl
    );
  END LOOP;
END $$;

-- Special Cross-Tenant Policy for Principal Company Depot Stock Visibility (`FR-DEPOT-06`)
-- Allows a linked Principal Company Tenant to view ONLY `COMPANY_DEPOT_CONSIGNMENT`
-- stock rows owned by that Principal inside the hosting Distributor's warehouse.
DROP POLICY IF EXISTS principal_depot_stock_visibility_policy ON stock_balances;
CREATE POLICY principal_depot_stock_visibility_policy ON stock_balances
  FOR SELECT
  USING (
    ownership_type = 'COMPANY_DEPOT_CONSIGNMENT'
    AND EXISTS (
      SELECT 1
      FROM company_depot_agreements cda
      WHERE cda.tenant_id = stock_balances.tenant_id
        AND cda.company_supplier_id = stock_balances.owner_supplier_id
        AND cda.linked_principal_tenant_id = current_tenant_uuid()
        AND cda.is_active = true
    )
  );

-- Allow verified global users to read their own memberships across tenants (Login & Multi-Store Switcher)
DROP POLICY IF EXISTS user_own_memberships_select_policy ON tenant_memberships;
CREATE POLICY user_own_memberships_select_policy ON tenant_memberships
  FOR SELECT
  USING (global_user_id = current_user_uuid());

-- Domain 8: Strict per-recipient read/update isolation on in_app_notifications
ALTER TABLE in_app_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE in_app_notifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_recipient_select_policy ON in_app_notifications;
CREATE POLICY notifications_recipient_select_policy ON in_app_notifications
  FOR SELECT
  USING (tenant_id = current_tenant_uuid() AND recipient_user_id = current_user_uuid());

DROP POLICY IF EXISTS notifications_recipient_update_policy ON in_app_notifications;
CREATE POLICY notifications_recipient_update_policy ON in_app_notifications
  FOR UPDATE
  USING (tenant_id = current_tenant_uuid() AND recipient_user_id = current_user_uuid())
  WITH CHECK (tenant_id = current_tenant_uuid() AND recipient_user_id = current_user_uuid());

DROP POLICY IF EXISTS notifications_tenant_insert_policy ON in_app_notifications;
CREATE POLICY notifications_tenant_insert_policy ON in_app_notifications
  FOR INSERT
  WITH CHECK (tenant_id = current_tenant_uuid());

-- Domain 8: Global (tenant_id IS NULL) + Tenant-scoped Ticker Announcements
ALTER TABLE system_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_announcements FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS announcements_read_policy ON system_announcements;
CREATE POLICY announcements_read_policy ON system_announcements
  FOR SELECT
  USING (tenant_id IS NULL OR tenant_id = current_tenant_uuid());

DROP POLICY IF EXISTS announcements_write_policy ON system_announcements;
CREATE POLICY announcements_write_policy ON system_announcements
  FOR ALL
  USING (
    tenant_id = current_tenant_uuid()
    OR current_setting('app.is_platform_admin', true) = 'true'
  )
  WITH CHECK (
    tenant_id = current_tenant_uuid()
    OR current_setting('app.is_platform_admin', true) = 'true'
  );
