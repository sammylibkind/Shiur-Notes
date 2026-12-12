ALTER TABLE "sources" ALTER COLUMN "type" SET DEFAULT '';--> statement-breakpoint
-- The old fixed types become the Hebrew words people would type.
UPDATE "sources" SET "type" = CASE "type"
  WHEN 'rishon' THEN 'ראשון'
  WHEN 'acharon' THEN 'אחרון'
  WHEN 'gemara' THEN 'גמרא'
  WHEN 'other' THEN ''
  ELSE "type" END;
