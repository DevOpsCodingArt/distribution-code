CREATE INDEX IF NOT EXISTS "idx_refresh_tokens_tenant_active" ON "auth_refresh_tokens" USING btree ("active_tenant_id","is_revoked","expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_logs_tenant_module_created" ON "immutable_audit_logs" USING btree ("tenant_id","module_name","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_invoices_tenant_open_khata" ON "sales_invoices" USING btree ("tenant_id","customer_id","balance_due_on_khata");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_invoices_tenant_date_epod" ON "sales_invoices" USING btree ("tenant_id","invoice_date","epod_status");
