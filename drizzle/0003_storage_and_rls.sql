ALTER TABLE "sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "source_images" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Supabase only: a private bucket for packet photos. Each user can read and
-- write only inside a folder named with their own user id. Skipped where the
-- storage schema doesn't exist (local development).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('source-images', 'source-images', false)
    ON CONFLICT (id) DO NOTHING;
    BEGIN
      EXECUTE $p$CREATE POLICY "source images: read own" ON storage.objects FOR SELECT TO authenticated
        USING (bucket_id = 'source-images' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
      EXECUTE $p$CREATE POLICY "source images: add own" ON storage.objects FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'source-images' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
      EXECUTE $p$CREATE POLICY "source images: delete own" ON storage.objects FOR DELETE TO authenticated
        USING (bucket_id = 'source-images' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
    EXCEPTION WHEN others THEN
      RAISE NOTICE 'Could not create storage policies: %', SQLERRM;
    END;
  END IF;
END $$;
