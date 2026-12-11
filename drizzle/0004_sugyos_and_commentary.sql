CREATE TABLE "sefaria_commentary" (
	"ref" text NOT NULL,
	"version_title" text NOT NULL,
	"lines" jsonb NOT NULL,
	"license" text NOT NULL,
	"version_source" text DEFAULT '' NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sefaria_commentary_ref_version_title_pk" PRIMARY KEY("ref","version_title")
);
--> statement-breakpoint
CREATE TABLE "shiur_sugyos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"shiur_id" uuid NOT NULL,
	"sugya_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gemara_passages" ADD COLUMN "sugya_id" uuid;--> statement-breakpoint
ALTER TABLE "gemara_passages" ADD COLUMN "text_kind" text DEFAULT 'gemara' NOT NULL;--> statement-breakpoint
ALTER TABLE "gemara_passages" ADD COLUMN "comment_index" integer;--> statement-breakpoint
ALTER TABLE "shiurim" ADD COLUMN "end_daf" integer;--> statement-breakpoint
ALTER TABLE "shiurim" ADD COLUMN "end_amud" text;--> statement-breakpoint
ALTER TABLE "shiur_sugyos" ADD CONSTRAINT "shiur_sugyos_shiur_id_shiurim_id_fk" FOREIGN KEY ("shiur_id") REFERENCES "public"."shiurim"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shiur_sugyos" ADD CONSTRAINT "shiur_sugyos_sugya_id_sugyos_id_fk" FOREIGN KEY ("sugya_id") REFERENCES "public"."sugyos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shiur_sugyos_unique" ON "shiur_sugyos" USING btree ("shiur_id","sugya_id");--> statement-breakpoint
CREATE INDEX "shiur_sugyos_sugya_idx" ON "shiur_sugyos" USING btree ("sugya_id");--> statement-breakpoint
ALTER TABLE "gemara_passages" ADD CONSTRAINT "gemara_passages_sugya_id_sugyos_id_fk" FOREIGN KEY ("sugya_id") REFERENCES "public"."sugyos"("id") ON DELETE set null ON UPDATE no action;