CREATE TABLE "counter_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"models" jsonb NOT NULL,
	"instructions" text NOT NULL,
	"notes" jsonb NOT NULL,
	"turns" jsonb NOT NULL,
	"spend_limit_usd" numeric(20, 9) NOT NULL,
	"spent_usd" numeric(20, 9) DEFAULT '0' NOT NULL,
	"run_id" uuid,
	"kept" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "counter_sessions_status_check" CHECK ("counter_sessions"."status" in ('open', 'finished'))
);
--> statement-breakpoint
ALTER TABLE "counter_sessions" ADD CONSTRAINT "counter_sessions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counter_sessions" ADD CONSTRAINT "counter_sessions_run_id_proof_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."proof_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counter_sessions" ADD CONSTRAINT "counter_sessions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counter_sessions" ADD CONSTRAINT "counter_sessions_project_workspace_fk" FOREIGN KEY ("project_id","workspace_id") REFERENCES "public"."projects"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "counter_sessions_one_open_idx" ON "counter_sessions" USING btree ("project_id") WHERE "counter_sessions"."status" = 'open';--> statement-breakpoint
CREATE INDEX "counter_sessions_project_idx" ON "counter_sessions" USING btree ("project_id","created_at");