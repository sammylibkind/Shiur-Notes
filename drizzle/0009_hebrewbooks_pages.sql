CREATE TABLE "hb_books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"book_id" integer NOT NULL,
	"title" text NOT NULL,
	"anchors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_page" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "source_images" ALTER COLUMN "original_path" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "source_images" ALTER COLUMN "display_path" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "source_images" ADD COLUMN "kind" text DEFAULT 'upload' NOT NULL;--> statement-breakpoint
ALTER TABLE "source_images" ADD COLUMN "hb_book" integer;--> statement-breakpoint
ALTER TABLE "source_images" ADD COLUMN "hb_page" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "hb_books_user_book" ON "hb_books" USING btree ("user_id","book_id");--> statement-breakpoint
ALTER TABLE "hb_books" ENABLE ROW LEVEL SECURITY;
