CREATE TABLE "gemara_passages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"shiur_id" uuid NOT NULL,
	"masechta" text NOT NULL,
	"daf" integer NOT NULL,
	"amud" text NOT NULL,
	"version_title" text NOT NULL,
	"start_segment" integer NOT NULL,
	"start_word" integer NOT NULL,
	"end_segment" integer NOT NULL,
	"end_word" integer NOT NULL,
	"sefaria_ref" text NOT NULL,
	"text_snapshot" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sefaria_texts" (
	"ref" text NOT NULL,
	"version_title" text NOT NULL,
	"he_ref" text NOT NULL,
	"segments" jsonb NOT NULL,
	"license" text NOT NULL,
	"version_source" text DEFAULT '' NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sefaria_texts_ref_version_title_pk" PRIMARY KEY("ref","version_title")
);
--> statement-breakpoint
CREATE TABLE "shiurim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"masechta" text NOT NULL,
	"daf" integer NOT NULL,
	"amud" text NOT NULL,
	"topic" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"sugya_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sugyos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"masechta" text NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gemara_passages" ADD CONSTRAINT "gemara_passages_shiur_id_shiurim_id_fk" FOREIGN KEY ("shiur_id") REFERENCES "public"."shiurim"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shiurim" ADD CONSTRAINT "shiurim_sugya_id_sugyos_id_fk" FOREIGN KEY ("sugya_id") REFERENCES "public"."sugyos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "passages_shiur_idx" ON "gemara_passages" USING btree ("shiur_id");--> statement-breakpoint
CREATE INDEX "passages_user_idx" ON "gemara_passages" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "shiurim_user_date_idx" ON "shiurim" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "sugyos_user_idx" ON "sugyos" USING btree ("user_id");