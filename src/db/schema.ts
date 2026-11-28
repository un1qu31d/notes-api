import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { Frontmatter, WikiLink } from '../notes/obsidian/obsidian-parser.js';

export const notes = pgTable(
  'notes',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
    /** Vault-relative folder, '' for the root. */
    folder: text().notNull().default(''),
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
    index('notes_tags_idx').using('gin', t.tags),
  ],
);

export type NoteRow = typeof notes.$inferSelect;
export type NewNoteRow = typeof notes.$inferInsert;
