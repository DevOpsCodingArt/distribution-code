CREATE TYPE "public"."announcement_audience" AS ENUM('ALL_USERS', 'COMPANY_STAFF_ONLY', 'CUSTOMERS_ONLY');--> statement-breakpoint
CREATE TYPE "public"."notification_event_type" AS ENUM('ORDER_PLACED', 'ORDER_APPROVED', 'ORDER_REJECTED', 'ORDER_DISPATCHED', 'ORDER_DELIVERED', 'CREDIT_HOLD', 'SOFT_LOCK_PREEMPTED', 'FLOOR_OVERRIDE_REQUEST', 'OVERRIDE_DECISION', 'CLAIM_SUBMITTED', 'CLAIM_APPROVED', 'CLAIM_REJECTED', 'PAYMENT_RECEIPT', 'PDC_BOUNCED', 'LOW_STOCK_ALERT', 'EXPIRY_WARNING', 'CHAT_MESSAGE', 'SYSTEM_BROADCAST');--> statement-breakpoint
CREATE TYPE "public"."notification_severity" AS ENUM('INFO', 'SUCCESS', 'WARNING', 'URGENT', 'CRITICAL');--> statement-breakpoint
CREATE TABLE "in_app_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"recipient_user_id" uuid NOT NULL,
	"recipient_role_type" "persona_role_type",
	"linked_customer_id" uuid,
	"event_type" "notification_event_type" NOT NULL,
	"severity" "notification_severity" DEFAULT 'INFO' NOT NULL,
	"title" varchar(160) NOT NULL,
	"message" text NOT NULL,
	"entity_type" varchar(50),
	"entity_id" uuid,
	"action_url" varchar(255),
	"group_key" varchar(120),
	"aggregate_count" integer DEFAULT 1 NOT NULL,
	"metadata" jsonb,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "system_announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"created_by_user_id" uuid NOT NULL,
	"title" varchar(100) NOT NULL,
	"message" text NOT NULL,
	"severity" "notification_severity" DEFAULT 'WARNING' NOT NULL,
	"audience" "announcement_audience" DEFAULT 'ALL_USERS' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_dismissible" boolean DEFAULT false NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"priority_order" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_recipient_user_id_global_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."global_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_linked_customer_id_customers_id_fk" FOREIGN KEY ("linked_customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_announcements" ADD CONSTRAINT "system_announcements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_announcements" ADD CONSTRAINT "system_announcements_created_by_user_id_global_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_notifications_recipient_unread" ON "in_app_notifications" USING btree ("tenant_id","recipient_user_id","is_read","created_at");--> statement-breakpoint
CREATE INDEX "idx_notifications_entity" ON "in_app_notifications" USING btree ("tenant_id","entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_notifications_unread_group" ON "in_app_notifications" USING btree ("tenant_id","recipient_user_id","group_key") WHERE is_read = false AND group_key IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_announcements_active_window" ON "system_announcements" USING btree ("is_active","tenant_id","starts_at","ends_at","priority_order");