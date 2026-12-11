-- Each existing day gets its sugya (or, if it had none, a sugya named after its
-- topic) as its first sugya, and that day's passages are placed in it.
DO $$
DECLARE
  r record;
  sid uuid;
BEGIN
  FOR r IN SELECT id, user_id, masechta, topic, sugya_id FROM shiurim LOOP
    sid := r.sugya_id;
    IF sid IS NULL AND btrim(r.topic) <> '' THEN
      SELECT id INTO sid FROM sugyos
        WHERE user_id = r.user_id AND masechta = r.masechta AND title = btrim(r.topic) LIMIT 1;
      IF sid IS NULL THEN
        INSERT INTO sugyos (user_id, masechta, title) VALUES (r.user_id, r.masechta, btrim(r.topic))
        RETURNING id INTO sid;
      END IF;
      UPDATE shiurim SET topic = '' WHERE id = r.id;
    END IF;
    IF sid IS NOT NULL THEN
      INSERT INTO shiur_sugyos (user_id, shiur_id, sugya_id, position)
        VALUES (r.user_id, r.id, sid, 0) ON CONFLICT DO NOTHING;
      UPDATE gemara_passages SET sugya_id = sid WHERE shiur_id = r.id AND sugya_id IS NULL;
    END IF;
  END LOOP;
END $$;--> statement-breakpoint
ALTER TABLE "shiur_sugyos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sefaria_commentary" ENABLE ROW LEVEL SECURITY;
