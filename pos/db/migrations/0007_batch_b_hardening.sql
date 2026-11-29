-- Batch B Hardening:
-- 1. Proper double-entry GL source_type enum variants for Supplier Payouts, Expense Voids, and POS Counter Returns.
-- 2. Database-level immutability trigger on immutable_audit_logs blocking UPDATE and direct DELETE.

ALTER TYPE journal_source_type ADD VALUE IF NOT EXISTS 'SUPPLIER_PAYMENT_SETTLEMENT';
ALTER TYPE journal_source_type ADD VALUE IF NOT EXISTS 'EXPENSE_VOID_REVERSAL';
ALTER TYPE journal_source_type ADD VALUE IF NOT EXISTS 'POS_COUNTER_RETURN_REFUND';

CREATE OR REPLACE FUNCTION prevent_immutable_audit_logs_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'immutable_audit_logs is strictly append-only: UPDATE is prohibited';
  END IF;
  -- Allow FK ON DELETE CASCADE when the parent tenant organization itself is deleted;
  -- block every direct DELETE on active tenants' audit history.
  IF EXISTS (SELECT 1 FROM tenants WHERE id = OLD.tenant_id) THEN
    RAISE EXCEPTION 'immutable_audit_logs is strictly append-only: DELETE is prohibited';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_audit_logs_lock ON immutable_audit_logs;
CREATE TRIGGER trg_immutable_audit_logs_lock
BEFORE UPDATE OR DELETE ON immutable_audit_logs
FOR EACH ROW
EXECUTE FUNCTION prevent_immutable_audit_logs_mutation();
