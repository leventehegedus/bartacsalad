CREATE TABLE "field" (
	"id" text PRIMARY KEY NOT NULL,
	"person_id" text NOT NULL,
	"label" text NOT NULL,
	"value" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_attempt" (
	"id" serial PRIMARY KEY NOT NULL,
	"ip" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"sex" text DEFAULT 'u' NOT NULL,
	"birth_date" text DEFAULT '' NOT NULL,
	"birth_place" text DEFAULT '' NOT NULL,
	"death_date" text DEFAULT '' NOT NULL,
	"death_place" text DEFAULT '' NOT NULL,
	"occupation" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"x" real DEFAULT 0 NOT NULL,
	"y" real DEFAULT 0 NOT NULL,
	"profile_photo_id" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo" (
	"id" text PRIMARY KEY NOT NULL,
	"person_id" text NOT NULL,
	"blob_path" text NOT NULL,
	"thumb_path" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"year" integer,
	"description" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "union" (
	"id" text PRIMARY KEY NOT NULL,
	"date_text" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "union_child" (
	"person_id" text PRIMARY KEY NOT NULL,
	"union_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "union_partner" (
	"union_id" text NOT NULL,
	"person_id" text NOT NULL,
	CONSTRAINT "union_partner_union_id_person_id_pk" PRIMARY KEY("union_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "field" ADD CONSTRAINT "field_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_profile_photo_id_photo_id_fk" FOREIGN KEY ("profile_photo_id") REFERENCES "public"."photo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "union_child" ADD CONSTRAINT "union_child_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "union_child" ADD CONSTRAINT "union_child_union_id_union_id_fk" FOREIGN KEY ("union_id") REFERENCES "public"."union"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "union_partner" ADD CONSTRAINT "union_partner_union_id_union_id_fk" FOREIGN KEY ("union_id") REFERENCES "public"."union"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "union_partner" ADD CONSTRAINT "union_partner_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "field_person_idx" ON "field" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "login_attempt_ip_idx" ON "login_attempt" USING btree ("ip","at");--> statement-breakpoint
CREATE INDEX "photo_person_idx" ON "photo" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "union_child_union_idx" ON "union_child" USING btree ("union_id");--> statement-breakpoint
CREATE INDEX "union_partner_person_idx" ON "union_partner" USING btree ("person_id");