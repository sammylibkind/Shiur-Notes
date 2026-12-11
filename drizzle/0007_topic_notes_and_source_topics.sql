ALTER TABLE "shiur_sugyos" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "sugya_id" uuid;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_sugya_id_sugyos_id_fk" FOREIGN KEY ("sugya_id") REFERENCES "public"."sugyos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Put existing sources into a topic: the topic of the passage they're connected to,
-- otherwise the day's first topic.
UPDATE "sources" s SET "sugya_id" = sub.sugya_id FROM (
  SELECT DISTINCT ON (c.from_source_id) c.from_source_id AS id, p.sugya_id
  FROM "connections" c JOIN "gemara_passages" p ON p.id = c.to_passage_id
  WHERE p.sugya_id IS NOT NULL
  ORDER BY c.from_source_id, c.created_at
) sub WHERE s.id = sub.id AND s.sugya_id IS NULL;--> statement-breakpoint
UPDATE "sources" s SET "sugya_id" = first.sugya_id FROM (
  SELECT DISTINCT ON (shiur_id) shiur_id, sugya_id FROM "shiur_sugyos" ORDER BY shiur_id, position, created_at
) first WHERE s.shiur_id = first.shiur_id AND s.sugya_id IS NULL;
