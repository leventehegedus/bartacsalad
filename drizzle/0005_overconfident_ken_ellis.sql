ALTER TABLE "story" ADD COLUMN "title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "story" ADD COLUMN "month" integer;--> statement-breakpoint
ALTER TABLE "story" ADD COLUMN "day" integer;--> statement-breakpoint
-- Existing stories get their first line as title; the text stays as the description.
UPDATE "story" SET "title" = left(btrim(substring(btrim("text", E' \t\r\n') from '^[^\n]*')), 100) WHERE "title" = '';
