CREATE TABLE "ai_spend_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"workspace_id" uuid,
	"workflow" text NOT NULL,
	"provider_id" text NOT NULL,
	"model_key" text NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"reserved_usd" numeric(18, 9) NOT NULL,
	"actual_usd" numeric(18, 9),
	"input_tokens" integer,
	"output_tokens" integer,
	"cached_input_tokens" integer,
	"estimated" boolean DEFAULT false NOT NULL,
	"price" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "ai_spend_ledger_status_check" CHECK ("ai_spend_ledger"."status" in ('reserved', 'settled', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_spend_ledger" ADD CONSTRAINT "ai_spend_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_spend_ledger" ADD CONSTRAINT "ai_spend_ledger_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_spend_ledger_created_idx" ON "ai_spend_ledger" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_spend_ledger_user_created_idx" ON "ai_spend_ledger" USING btree ("user_id","created_at");