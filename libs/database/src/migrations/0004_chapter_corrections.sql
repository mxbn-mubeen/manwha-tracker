-- Chapter correction, duplicate detection & ignored source entries schema

ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "normalized_url" text;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'accepted' NOT NULL;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "duplicate_of_chapter_id" integer;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "content_fingerprint" text;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "correction_note" text;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "ignored_source_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"manhwa_id" integer NOT NULL,
	"source_id" integer,
	"reported_chapter_num" real NOT NULL,
	"raw_url" text,
	"normalized_url" text NOT NULL,
	"reason" text NOT NULL,
	"rejected_fingerprint" text,
	"latest_detected_fingerprint" text,
	"latest_detected_chapter_num" real,
	"latest_detected_title" text,
	"latest_detected_published_at" timestamp,
	"status" varchar(30) DEFAULT 'ignored' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_checked_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ignored_source_entries_manhwa_id_source_id_normalized_url_unique" UNIQUE("manhwa_id","source_id","normalized_url")
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "ignored_source_entries" ADD CONSTRAINT "ignored_source_entries_manhwa_id_manhwa_id_fk"
    FOREIGN KEY ("manhwa_id") REFERENCES "public"."manhwa"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "ignored_source_entries" ADD CONSTRAINT "ignored_source_entries_source_id_sources_id_fk"
    FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "chapter_corrections" (
	"id" serial PRIMARY KEY NOT NULL,
	"manhwa_id" integer NOT NULL,
	"chapter_id" integer,
	"source_id" integer,
	"action" varchar(40) NOT NULL,
	"original_chapter_num" real,
	"corrected_chapter_num" real,
	"target_duplicate_chapter_num" real,
	"normalized_url" text,
	"reason" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "chapter_corrections" ADD CONSTRAINT "chapter_corrections_manhwa_id_manhwa_id_fk"
    FOREIGN KEY ("manhwa_id") REFERENCES "public"."manhwa"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
