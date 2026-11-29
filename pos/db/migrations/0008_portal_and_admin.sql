-- ============================================================================
-- MIGRATION 0008: SELF-SERVICE PORTAL CART (RLS) + SAAS TENANT PLAN QUOTAS
-- Fully idempotent for staging & production PostgreSQL deployments.
-- ============================================================================

-- 1. Add SaaS-admin-controlled plan quotas column on tenants
ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS plan_quotas jsonb NOT NULL
  DEFAULT '{"maxUsers":25,"maxBranches":3,"maxWarehouses":5}'::jsonb;

-- 2. Persistent customer portal cart table with strict tenant RLS isolation
CREATE TABLE IF NOT EXISTS portal_cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  global_user_id uuid NOT NULL REFERENCES global_users(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  uom_level uom_level NOT NULL DEFAULT 'PIECE',
  qty numeric(14, 4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_cart_tenant_user_cust
  ON portal_cart_items (tenant_id, global_user_id, customer_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_portal_cart_line
  ON portal_cart_items (tenant_id, global_user_id, customer_id, product_id, uom_level);

ALTER TABLE portal_cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_portal_cart_items ON portal_cart_items;
CREATE POLICY tenant_isolation_portal_cart_items
  ON portal_cart_items
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
