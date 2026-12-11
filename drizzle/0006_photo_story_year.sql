-- A story's photo takes the story's year.
UPDATE "photo" SET "year" = "story"."year" FROM "story" WHERE "photo"."story_id" = "story"."id";
