import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, arrayContains, desc, eq, ilike, lt, type SQL } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { type NewNoteRow, type NoteRow, notes } from '../db/schema.js';
import { NoteAlreadyExistsException, notePath } from './notes.errors.js';

export interface NotesPageQuery {
  limit: number;
  cursor?: number;
  folder?: string;
  tag?: string;
  q?: string;
}

@Injectable()
export class NotesRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async create(values: NewNoteRow & { title: string }): Promise<NoteRow> {
    try {
      const [row] = await this.db.insert(notes).values(values).returning();
      return row;
    } catch (error) {
      if (isUniqueViolation(error)) throw new NoteAlreadyExistsException(notePath(values.folder ?? '', values.title), error);
      throw error;
    }
  }

  async findById(id: number): Promise<NoteRow | undefined> {
    const [row] = await this.db.select().from(notes).where(eq(notes.id, id)).limit(1);
    return row;
  }

  /** Newest first. Fetches limit + 1 rows: the extra one says whether there's a next page. */
  async page({ limit, cursor, folder, tag, q }: NotesPageQuery): Promise<{ items: NoteRow[]; nextCursor: number | null }> {
    const filters: (SQL | undefined)[] = [
      cursor ? lt(notes.id, cursor) : undefined,
      folder !== undefined ? eq(notes.folder, folder) : undefined,
      tag ? arrayContains(notes.tags, [tag]) : undefined,
      q ? ilike(notes.title, `%${escapeLike(q)}%`) : undefined,
    ];
    const rows = await this.db
      .select()
      .from(notes)
      .where(and(...filters))
      .orderBy(desc(notes.id))
      .limit(limit + 1);
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
  }

  /** One statement: a note deleted meanwhile is simply not found (undefined). */
  async update(id: number, changes: Partial<NewNoteRow>): Promise<NoteRow | undefined> {
    try {
      const [row] = await this.db.update(notes).set(changes).where(eq(notes.id, id)).returning();
      return row;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Only to name the clashing path in the error: a rename may change just the title or just the folder.
      const current = await this.findById(id);
      const folder = changes.folder ?? current?.folder ?? '';
      const title = changes.title ?? current?.title ?? '';
      throw new NoteAlreadyExistsException(notePath(folder, title), error);
    }
  }

  async delete(id: number): Promise<boolean> {
    const rows = await this.db.delete(notes).where(eq(notes.id, id)).returning({ id: notes.id });
    return rows.length > 0;
  }
}

/** Drizzle wraps the driver's error: walk the causes for PostgreSQL's unique_violation. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
