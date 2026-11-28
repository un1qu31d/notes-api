CREATE TABLE "folders" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "folders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"path" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "notes_folder_position_idx" ON "notes" ("folder","position");--> statement-breakpoint
-- Backfill (hand-written): the root folder, every folder existing notes live in plus its ancestors, and a
-- 0-based order per folder (oldest first), all before the foreign key is checked.
INSERT INTO "folders" ("path") VALUES ('');--> statement-breakpoint
INSERT INTO "folders" ("path")
SELECT DISTINCT array_to_string((string_to_array(n."folder", '/'))[1:i], '/')
FROM "notes" n, generate_series(1, cardinality(string_to_array(n."folder", '/'))) AS i
WHERE n."folder" <> ''
ON CONFLICT ("path") DO NOTHING;--> statement-breakpoint
UPDATE "notes" n SET "position" = o.rn
FROM (SELECT "id", row_number() OVER (PARTITION BY "folder" ORDER BY "id") - 1 AS rn FROM "notes") o
WHERE n."id" = o."id";--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_folder_folders_path_fkey" FOREIGN KEY ("folder") REFERENCES "folders"("path") ON DELETE RESTRICT ON UPDATE CASCADE;