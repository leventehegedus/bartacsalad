CREATE TABLE "photo_person" (
	"photo_id" text NOT NULL,
	"person_id" text NOT NULL,
	CONSTRAINT "photo_person_photo_id_person_id_pk" PRIMARY KEY("photo_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "story_id" text;--> statement-breakpoint
ALTER TABLE "photo_person" ADD CONSTRAINT "photo_person_photo_id_photo_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_person" ADD CONSTRAINT "photo_person_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photo_person_person_idx" ON "photo_person" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_story_id_story_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."story"("id") ON DELETE cascade ON UPDATE no action;