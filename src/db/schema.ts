import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { Frontmatter, WikiLink } from '../notes/obsidian/obsidian-parser.js';

/** The vault root: always present (seeded by the migration), never renamed or deleted. */
export const ROOT_FOLDER_PATH = '';

export const folders = pgTable('folders', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  /** Vault-relative, e.g. `Projects/2026`; `''` is the root. */
  path: text().notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notes = pgTable(
  'notes',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
    /** Renaming a folder's path cascades here; a folder with notes can't be deleted out from under them. */
    folder: text()
      .notNull()
      .default(ROOT_FOLDER_PATH)
      .references(() => folders.path, { onUpdate: 'cascade', onDelete: 'restrict' }),
    /** 0-based order inside the folder, kept dense (0..n-1) under the folder row's lock. */
    position: integer().notNull().default(0),
    /** The note exactly as written in Obsidian, frontmatter included. */
    content: text().notNull().default(''),
    // Derived from `content` on every write, so they're always in sync with it.
    frontmatter: jsonb().$type<Frontmatter>().notNull().default({}),
    tags: text().array().notNull().default([]),
    aliases: text().array().notNull().default([]),
    links: jsonb().$type<WikiLink[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    // One file per path, as in a vault.
    uniqueIndex('notes_folder_title_key').on(t.folder, t.title),
    index('notes_folder_position_idx').on(t.folder, t.position),
    index('notes_tags_idx').using('gin', t.tags),
  ],
);

export type FolderRow = typeof folders.$inferSelect;
export type NoteRow = typeof notes.$inferSelect;
export type NewNoteRow = typeof notes.$inferInsert;
