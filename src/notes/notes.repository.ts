import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, arrayContains, asc, count, desc, eq, gt, gte, ilike, lt, ne, type SQL, sql } from 'drizzle-orm';
import { ConcurrentModificationException } from '../common/errors/concurrent-modification.exception.js';
import type { Database, Transaction } from '../db/database.js';
import { isRetryableTransactionError, isUniqueViolation } from '../db/db-errors.js';
import { lockAndEnsureFolders, lockFolders } from '../db/folder-tree.js';
import { type NewNoteRow, type NoteRow, notes } from '../db/schema.js';
import { NoteAlreadyExistsException, NoteModifiedException, NoteOrderMismatchException, notePath } from './notes.errors.js';

export interface NotesPageQuery {
  limit: number;
  cursor?: number;
  folder?: string;
  tag?: string;
  q?: string;
  name?: string;
}

export type NoteContentColumns = Pick<NewNoteRow, 'content' | 'frontmatter' | 'tags' | 'aliases' | 'links'>;
export type NoteChanges = Partial<Pick<NewNoteRow, 'title' | 'folder'> & NoteContentColumns>;

/** Shifting siblings changes their order, not the note: leave their `updatedAt` alone. */
const keepUpdatedAt = { updatedAt: sql`${notes.updatedAt}` };

@Injectable()
export class NotesRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Inserts at `position` (0-based, clamped; default: the end of the folder), creating the folder if needed. */
  async create(values: { title: string; folder: string } & NoteContentColumns, position?: number): Promise<NoteRow> {
    return this.write(notePath(values.folder, values.title), async (tx) => {
      await lockAndEnsureFolders(tx, values.folder);
      const at = clamp(position, await countIn(tx, values.folder));
      await openGap(tx, values.folder, at);
      const [row] = await tx
        .insert(notes)
        .values({ ...values, position: at })
        .returning();
      return row;
    });
  }

  async findById(id: number): Promise<NoteRow | undefined> {
    const [row] = await this.db.select().from(notes).where(eq(notes.id, id)).limit(1);
    return row;
  }

  /** Newest first, across folders. Fetches limit + 1 rows: the extra one says whether there's a next page. */
  async page({ limit, cursor, folder, tag, q, name }: NotesPageQuery): Promise<{ items: NoteRow[]; nextCursor: number | null }> {
    const filters: (SQL | undefined)[] = [
      cursor ? lt(notes.id, cursor) : undefined,
      folder !== undefined ? eq(notes.folder, folder) : undefined,
      tag ? arrayContains(notes.tags, [tag]) : undefined,
      q ? ilike(notes.title, `%${escapeLike(q)}%`) : undefined,
      name
        ? sql`(lower(${notes.title}) = lower(${name}) or exists (select 1 from unnest(${notes.aliases}) a where lower(a) = lower(${name})))`
        : undefined,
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

  /** A folder's notes in their order. The cursor is the position to continue from. */
  async pageInFolder(folder: string, limit: number, cursor = 0): Promise<{ items: NoteRow[]; nextCursor: number | null }> {
    const rows = await this.db
      .select()
      .from(notes)
      .where(and(eq(notes.folder, folder), gte(notes.position, cursor)))
      .orderBy(asc(notes.position))
      .limit(limit + 1);
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? items[items.length - 1].position + 1 : null };
  }

  /**
   * Updates fields and, when `folder` or `position` is given, moves the note: out of its old place (closing
   * the gap) and into the new one (default: the end of the new folder, or where it was if the folder is unchanged).
   * With `expectedUpdatedAt`, throws NoteModifiedException if the note has been changed since then.
   */
  update(id: number, changes: NoteChanges, position?: number, expectedUpdatedAt?: Date): Promise<NoteRow | undefined> {
    return retryOnConflict(() => this.tryUpdate(id, changes, position, expectedUpdatedAt));
  }

  private async tryUpdate(
    id: number,
    changes: NoteChanges,
    position?: number,
    expectedUpdatedAt?: Date,
  ): Promise<NoteRow | undefined> {
    const before = await this.findById(id);
    if (!before) return undefined;
    const target = changes.folder ?? before.folder;

    return this.write(notePath(target, changes.title ?? before.title), async (tx) => {
      // Folders first, then the note row: the same order as every other write, so none of them deadlock.
      await lockAndEnsureFolders(tx, target, [before.folder]);
      const current = await lockNote(tx, id);
      if (!current) return undefined;
      if (isStale(current.updatedAt, expectedUpdatedAt)) throw new NoteModifiedException(id, expectedUpdatedAt!);
      if (current.folder !== before.folder) throw new ConcurrentModificationException(`Note ${id}`);

      const moving = target !== current.folder || (position !== undefined && position !== current.position);
      let at = current.position;
      if (moving) {
        await closeGap(tx, current.folder, current.position, id);
        at = clamp(position ?? (target === current.folder ? current.position : undefined), await countIn(tx, target, id));
        await openGap(tx, target, at, id);
      }
      const [row] = await tx
        .update(notes)
        .set({ ...changes, folder: target, position: at })
        .where(eq(notes.id, id))
        .returning();
      return row;
    });
  }

  delete(id: number): Promise<boolean> {
    return retryOnConflict(() => this.tryDelete(id));
  }

  private async tryDelete(id: number): Promise<boolean> {
    const before = await this.findById(id);
    if (!before) return false;
    return this.write(null, async (tx) => {
      await lockFolders(tx, [before.folder]);
      const current = await lockNote(tx, id);
      if (!current) return false;
      if (current.folder !== before.folder) throw new ConcurrentModificationException(`Note ${id}`);
      await tx.delete(notes).where(eq(notes.id, id));
      await closeGap(tx, current.folder, current.position, id);
      return true;
    });
  }

  /** Sets the whole order of a folder. `noteIds` must be exactly the folder's notes. Returns false if the folder is gone. */
  async reorder(folder: string, noteIds: number[]): Promise<boolean> {
    return this.write(null, async (tx) => {
      const locked = await lockFolders(tx, [folder]);
      if (!locked.has(folder)) return false;

      const present = (await tx.select({ id: notes.id }).from(notes).where(eq(notes.folder, folder))).map((r) => r.id);
      const wanted = new Set(noteIds);
      const missing = present.filter((noteId) => !wanted.has(noteId));
      const have = new Set(present);
      const unexpected = noteIds.filter((noteId) => !have.has(noteId));
      if (missing.length || unexpected.length) throw new NoteOrderMismatchException(folder, missing, unexpected);

      if (noteIds.length > 0) {
        const ids = sql.join(
          noteIds.map((noteId) => sql`${noteId}`),
          sql`, `,
        );
        await tx.execute(sql`
          update ${notes} set position = o.ord - 1
          from unnest(array[${ids}]::int[]) with ordinality as o(id, ord)
          where ${notes.id} = o.id`);
      }
      return true;
    });
  }

  /** Runs a write in a transaction and maps the database errors a client can cause or retry. */
  private async write<T>(pathForConflict: string | null, work: (tx: Transaction) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(work);
    } catch (error) {
      if (pathForConflict && isUniqueViolation(error)) throw new NoteAlreadyExistsException(pathForConflict, error);
      if (isRetryableTransactionError(error)) throw new ConcurrentModificationException('The folder');
      throw error;
    }
  }
}

/**
 * The note's folder is read before its lock is taken (folders must be locked first), so a concurrent move
 * can make that read stale; the attempt then rolls back with ConcurrentModificationException. Retrying
 * re-reads it. Only after the last attempt does the client see the 409.
 */
async function retryOnConflict<T>(attempt: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (!(error instanceof ConcurrentModificationException) || i >= attempts) throw error;
    }
  }
}

/** True when the client expected a version of the note (by `updatedAt`) that is no longer the current one. */
export function isStale(current: Date, expected?: Date): boolean {
  return expected !== undefined && current.getTime() !== expected.getTime();
}

async function lockNote(tx: Transaction, id: number): Promise<NoteRow | undefined> {
  const [row] = await tx.select().from(notes).where(eq(notes.id, id)).for('update');
  return row;
}

async function countIn(tx: Transaction, folder: string, excludeId?: number): Promise<number> {
  const [{ n }] = await tx
    .select({ n: count() })
    .from(notes)
    .where(and(eq(notes.folder, folder), excludeId === undefined ? undefined : ne(notes.id, excludeId)));
  return n;
}

/** Makes room at `position`: everything from there on moves down one. */
async function openGap(tx: Transaction, folder: string, position: number, excludeId?: number): Promise<void> {
  await tx
    .update(notes)
    .set({ position: sql`${notes.position} + 1`, ...keepUpdatedAt })
    .where(and(eq(notes.folder, folder), gte(notes.position, position), excludeId === undefined ? undefined : ne(notes.id, excludeId)));
}

/** Fills the hole a note left at `position`. */
async function closeGap(tx: Transaction, folder: string, position: number, excludeId: number): Promise<void> {
  await tx
    .update(notes)
    .set({ position: sql`${notes.position} - 1`, ...keepUpdatedAt })
    .where(and(eq(notes.folder, folder), gt(notes.position, position), ne(notes.id, excludeId)));
}

/** A requested position past the end means "at the end". */
function clamp(position: number | undefined, size: number): number {
  return position === undefined ? size : Math.min(Math.max(position, 0), size);
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
