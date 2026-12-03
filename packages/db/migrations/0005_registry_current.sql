CREATE TABLE "registry_current" (
	"offering_id" uuid NOT NULL,
	"field" text NOT NULL,
	"value" text,
	"number" numeric,
	"status" text NOT NULL,
	"last_confirmed_at" timestamp with time zone NOT NULL,
	"sources" integer NOT NULL,
	CONSTRAINT "registry_current_offering_id_field_pk" PRIMARY KEY("offering_id","field")
);
--> statement-breakpoint
ALTER TABLE "registry_current" ADD CONSTRAINT "registry_current_offering_id_registry_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."registry_offerings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "registry_current_field_number_idx" ON "registry_current" USING btree ("field","number");--> statement-breakpoint
CREATE INDEX "registry_current_field_value_idx" ON "registry_current" USING btree ("field","value");