-- Phase 1 Partial & Covering Indexes (Zero single-row trigger tables to avoid POS checkout lock contention)
CREATE INDEX IF NOT EXISTS "idx_stock_bal_active_cov"
  ON "stock_balances" USING btree ("tenant_id", "warehouse_id", "product_id", "stock_bucket")
  INCLUDE ("batch_id", "quantity_in_base_uom", "ownership_type", "bin_id", "owner_supplier_id")
  WHERE ("quantity_in_base_uom" > 0);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_reservations_active_cov"
  ON "stock_reservations" USING btree ("tenant_id", "stock_balance_id", "sales_order_id")
  INCLUDE ("reserved_base_qty", "soft_lock_expires_at")
  WHERE ("status" = 'ACTIVE_LOCK');--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_invoices_unpaid_partial"
  ON "sales_invoices" USING btree ("tenant_id", "customer_id", "invoice_date")
  INCLUDE ("balance_due_on_khata", "net_payable_amount")
  WHERE ("balance_due_on_khata" > 0);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_collections_prov_cash_partial"
  ON "payment_collections" USING btree ("tenant_id", "collected_by_user_id", "collected_at" DESC)
  INCLUDE ("amount_collected", "payment_mode")
  WHERE ("verification_status" = 'PROVISIONAL_COLLECTED_IN_FIELD' AND "eod_handover_id" IS NULL);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_pdc_active_maturity"
  ON "post_dated_cheque_vault" USING btree ("tenant_id", "cheque_maturity_date")
  INCLUDE ("customer_id", "cheque_amount", "status")
  WHERE ("status" IN ('COLLECTED_IN_FIELD', 'IN_CASHIER_SAFE', 'DEPOSITED_IN_BANK'));--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_approvals_pending_partial"
  ON "maker_checker_approvals" USING btree ("tenant_id", "created_at" DESC)
  WHERE ("status" = 'PENDING');--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_audit_logs_keyset"
  ON "immutable_audit_logs" USING btree ("tenant_id", "created_at" DESC, "id" DESC);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_journal_entries_keyset"
  ON "journal_entries" USING btree ("tenant_id", "entry_date" DESC, "created_at" DESC, "id" DESC);
