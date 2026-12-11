-- The app reads and writes through a direct server-side connection only.
-- Enabling RLS with no policies blocks Supabase's public REST API (anon key)
-- from reading or changing these tables.
ALTER TABLE "sugyos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shiurim" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gemara_passages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sefaria_texts" ENABLE ROW LEVEL SECURITY;
