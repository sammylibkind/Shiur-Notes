CREATE TABLE "connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"shiur_id" uuid NOT NULL,
	"from_source_id" uuid NOT NULL,
	"to_passage_id" uuid,
	"to_source_id" uuid,
	"relation" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connections_one_target" CHECK (("connections"."to_passage_id" is not null)::int + ("connections"."to_source_id" is not null)::int = 1)
);
--> statement-breakpoint
CREATE TABLE "source_images" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"original_path" text NOT NULL,
	"display_path" text NOT NULL,
	"original_type" text DEFAULT 'image/jpeg' NOT NULL,
	"width" integer,
	"height" integer,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"shiur_id" uuid NOT NULL,
	"type" text NOT NULL,
	"sefer" text DEFAULT '' NOT NULL,
	"dibbur_hamaschil" text DEFAULT '' NOT NULL,
	"masechta" text,
	"daf" integer,
	"amud" text,
	"reference" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_shiur_id_shiurim_id_fk" FOREIGN KEY ("shiur_id") REFERENCES "public"."shiurim"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_from_source_id_sources_id_fk" FOREIGN KEY ("from_source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_to_passage_id_gemara_passages_id_fk" FOREIGN KEY ("to_passage_id") REFERENCES "public"."gemara_passages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_to_source_id_sources_id_fk" FOREIGN KEY ("to_source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_images" ADD CONSTRAINT "source_images_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_shiur_id_shiurim_id_fk" FOREIGN KEY ("shiur_id") REFERENCES "public"."shiurim"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connections_shiur_idx" ON "connections" USING btree ("shiur_id");--> statement-breakpoint
CREATE INDEX "connections_from_idx" ON "connections" USING btree ("from_source_id");--> statement-breakpoint
CREATE INDEX "source_images_source_idx" ON "source_images" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "sources_shiur_idx" ON "sources" USING btree ("shiur_id");--> statement-breakpoint
CREATE INDEX "sources_user_idx" ON "sources" USING btree ("user_id");