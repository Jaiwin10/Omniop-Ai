CREATE TABLE "proof_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"case_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"model_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"output" text,
	"auto_pass" boolean,
	"reason" text DEFAULT '' NOT NULL,
	"human_pass" boolean,
	"latency_ms" integer,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric(20, 9) DEFAULT '0' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error_kind" text,
	CONSTRAINT "proof_results_status_check" CHECK ("proof_results"."status" in ('pending', 'done', 'failed', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "proof_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"status" text NOT NULL,
	"stop_reason" text,
	"instructions" text NOT NULL,
	"max_output_tokens" integer NOT NULL,
	"cases" jsonb NOT NULL,
	"models" jsonb NOT NULL,
	"spend_limit_usd" numeric(20, 9) NOT NULL,
	"worst_case_usd" numeric(20, 9) NOT NULL,
	"spent_usd" numeric(20, 9) DEFAULT '0' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "proof_runs_id_workspace_unique" UNIQUE("id","workspace_id"),
	CONSTRAINT "proof_runs_status_check" CHECK ("proof_runs"."status" in ('running', 'done', 'cancelled', 'stopped', 'interrupted'))
);
--> statement-breakpoint
CREATE TABLE "proof_sets" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"task_set" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"provider_id" text NOT NULL,
	"label" text NOT NULL,
	"sealed" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "provider_keys_workspace_provider_unique" UNIQUE("workspace_id","provider_id"),
	CONSTRAINT "provider_keys_provider_check" CHECK ("provider_keys"."provider_id" in ('google', 'anthropic', 'openai'))
);
--> statement-breakpoint
ALTER TABLE "proof_results" ADD CONSTRAINT "proof_results_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_results" ADD CONSTRAINT "proof_results_run_workspace_fk" FOREIGN KEY ("run_id","workspace_id") REFERENCES "public"."proof_runs"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_runs" ADD CONSTRAINT "proof_runs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_runs" ADD CONSTRAINT "proof_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_runs" ADD CONSTRAINT "proof_runs_project_workspace_fk" FOREIGN KEY ("project_id","workspace_id") REFERENCES "public"."projects"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_sets" ADD CONSTRAINT "proof_sets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_sets" ADD CONSTRAINT "proof_sets_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_sets" ADD CONSTRAINT "proof_sets_project_workspace_fk" FOREIGN KEY ("project_id","workspace_id") REFERENCES "public"."projects"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_keys" ADD CONSTRAINT "provider_keys_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_keys" ADD CONSTRAINT "provider_keys_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proof_results_run_idx" ON "proof_results" USING btree ("run_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "proof_runs_one_running_idx" ON "proof_runs" USING btree ("workspace_id") WHERE "proof_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX "proof_runs_project_idx" ON "proof_runs" USING btree ("project_id","created_at");