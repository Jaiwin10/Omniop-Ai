CREATE TABLE "registry_disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offering_id" uuid NOT NULL,
	"field" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"values" jsonb NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution_note" text,
	CONSTRAINT "registry_disputes_status_check" CHECK ("registry_disputes"."status" in ('open', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "registry_observations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offering_id" uuid NOT NULL,
	"field" text NOT NULL,
	"source_id" text NOT NULL,
	"value" text NOT NULL,
	"run_id" uuid,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_by" uuid,
	"evidence_url" text
);
--> statement-breakpoint
CREATE TABLE "registry_offerings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" text NOT NULL,
	"model_key" text NOT NULL,
	"display_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registry_providers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"docs_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registry_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"content_sha256" text,
	"counts" jsonb,
	"error" text,
	CONSTRAINT "registry_runs_status_check" CHECK ("registry_runs"."status" in ('running', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "registry_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"licence" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "registry_sources_kind_check" CHECK ("registry_sources"."kind" in ('catalog', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "registry_disputes" ADD CONSTRAINT "registry_disputes_offering_id_registry_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."registry_offerings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_disputes" ADD CONSTRAINT "registry_disputes_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_observations" ADD CONSTRAINT "registry_observations_offering_id_registry_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."registry_offerings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_observations" ADD CONSTRAINT "registry_observations_source_id_registry_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."registry_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_observations" ADD CONSTRAINT "registry_observations_run_id_registry_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."registry_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_observations" ADD CONSTRAINT "registry_observations_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_offerings" ADD CONSTRAINT "registry_offerings_provider_id_registry_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."registry_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_runs" ADD CONSTRAINT "registry_runs_source_id_registry_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."registry_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "registry_disputes_one_open" ON "registry_disputes" USING btree ("offering_id","field") WHERE "registry_disputes"."status" = 'open';--> statement-breakpoint
CREATE INDEX "registry_observations_current" ON "registry_observations" USING btree ("offering_id","field","source_id","first_seen_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "registry_offerings_identity" ON "registry_offerings" USING btree ("provider_id","model_key");--> statement-breakpoint
CREATE INDEX "registry_runs_source_started" ON "registry_runs" USING btree ("source_id","started_at");