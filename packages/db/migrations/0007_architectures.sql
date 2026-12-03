CREATE TABLE "architecture_edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"architecture_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"from_key" text NOT NULL,
	"to_key" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "architecture_edges_kind_check" CHECK ("architecture_edges"."kind" in ('depends_on', 'calls', 'costs_through'))
);
--> statement-breakpoint
CREATE TABLE "architecture_nodes" (
	"architecture_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"monthly_usd" numeric(18, 9),
	CONSTRAINT "architecture_nodes_architecture_id_key_pk" PRIMARY KEY("architecture_id","key"),
	CONSTRAINT "architecture_nodes_kind_check" CHECK ("architecture_nodes"."kind" in ('app', 'component', 'model', 'provider'))
);
--> statement-breakpoint
CREATE TABLE "architectures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"brief_version" integer NOT NULL,
	"generation" integer NOT NULL,
	"position" integer NOT NULL,
	"option" jsonb NOT NULL,
	"assumptions" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "architectures_id_workspace_unique" UNIQUE("id","workspace_id"),
	CONSTRAINT "architectures_generation_position_unique" UNIQUE("project_id","generation","position")
);
--> statement-breakpoint
ALTER TABLE "architecture_edges" ADD CONSTRAINT "architecture_edges_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architecture_edges" ADD CONSTRAINT "architecture_edges_architecture_workspace_fk" FOREIGN KEY ("architecture_id","workspace_id") REFERENCES "public"."architectures"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architecture_edges" ADD CONSTRAINT "architecture_edges_from_fk" FOREIGN KEY ("architecture_id","from_key") REFERENCES "public"."architecture_nodes"("architecture_id","key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architecture_edges" ADD CONSTRAINT "architecture_edges_to_fk" FOREIGN KEY ("architecture_id","to_key") REFERENCES "public"."architecture_nodes"("architecture_id","key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architecture_nodes" ADD CONSTRAINT "architecture_nodes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architecture_nodes" ADD CONSTRAINT "architecture_nodes_architecture_workspace_fk" FOREIGN KEY ("architecture_id","workspace_id") REFERENCES "public"."architectures"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architectures" ADD CONSTRAINT "architectures_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architectures" ADD CONSTRAINT "architectures_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "architectures" ADD CONSTRAINT "architectures_project_workspace_fk" FOREIGN KEY ("project_id","workspace_id") REFERENCES "public"."projects"("id","workspace_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "architecture_edges_to_idx" ON "architecture_edges" USING btree ("architecture_id","to_key");--> statement-breakpoint
CREATE INDEX "architectures_project_generation_idx" ON "architectures" USING btree ("project_id","generation");