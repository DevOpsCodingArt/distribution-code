ALTER TABLE "tenant_memberships" ADD COLUMN "permission_group_id" uuid;--> statement-breakpoint
CREATE INDEX "idx_memberships_perm_group" ON "tenant_memberships" USING btree ("permission_group_id");