import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { count, eq, getTableColumns, sql } from 'drizzle-orm';
import { ConcurrentModificationException } from '../common/errors/concurrent-modification.exception.js';
import type { Database, Transaction } from '../db/database.js';
import { isRetryableTransactionError, isUniqueViolation } from '../db/db-errors.js';
import { inSubtree, lockAndEnsureFolders, lockSubtree, lockSubtreeAndEnsure, parentOf } from '../db/folder-tree.js';
import { type FolderRow, folders, notes } from '../db/schema.js';
import { FolderAlreadyExistsException, FolderNotEmptyException } from './folders.errors.js';

export type FolderWithCount = FolderRow & { noteCount: number };

@Injectable()
export class FoldersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Every folder, root first, parents before their children. */
  list(): Promise<FolderWithCount[]> {
    return this.withCounts().orderBy(sql`${folders.path} collate "C"`);
  }

  async findById(id: number): Promise<FolderWithCount | undefined> {
    const [row] = await this.withCounts().where(eq(folders.id, id));
    return row;
  }

  async findByPath(path: string): Promise<FolderWithCount | undefined> {
    const [row] = await this.withCounts().where(eq(folders.path, path));
    return row;
  }

  /** Creates the folder and any missing parents. */
  async create(path: string): Promise<void> {
    await this.write(path, async (tx) => {
      const parent = parentOf(path) ?? '';
      await lockAndEnsureFolders(tx, parent);
      // No ON CONFLICT: an existing folder is the client's 409.
      await tx.insert(folders).values({ path });
    });
  }

  /**
   * Moves the folder and its whole subtree from `from` to `to` in one statement. Notes follow through the
   * foreign key's ON UPDATE CASCADE, keeping their order.
   */
  async move(id: number, from: string, to: string): Promise<void> {
    await this.write(to, async (tx) => {
      const subtree = await lockSubtreeAndEnsure(tx, from, parentOf(to) ?? '');
      // Throw, don't return: the parents just created for `to` must roll back too.
      if (!subtree.some((f) => f.id === id && f.path === from)) throw new ConcurrentModificationException(`Folder ${id}`);
      await tx
        .update(folders)
        // length() in SQL, not JS: Postgres counts characters, JS counts UTF-16 units (emoji differ).
        .set({ path: sql`${to} || substr(${folders.path}, length(${from}) + 1)` })
        .where(inSubtree(folders.path, from));
    });
  }

  /** Returns false if the folder no longer exists at `path`. */
  async delete(id: number, path: string, recursive: boolean): Promise<boolean> {
    return this.write(null, async (tx) => {
      const subtree = await lockSubtree(tx, path);
      if (!subtree.some((f) => f.id === id && f.path === path)) return false;

      if (!recursive) {
        const [{ n }] = await tx.select({ n: count() }).from(notes).where(eq(notes.folder, path));
        if (n > 0 || subtree.length > 1) throw new FolderNotEmptyException(path, n, subtree.length - 1);
      }
      // Notes first: the foreign key won't let a folder go while notes are in it.
      await tx.delete(notes).where(inSubtree(notes.folder, path));
      await tx.delete(folders).where(inSubtree(folders.path, path));
      return true;
    });
  }

  private withCounts() {
    return this.db
      .select({ ...getTableColumns(folders), noteCount: count(notes.id) })
      .from(folders)
      .leftJoin(notes, eq(notes.folder, folders.path))
      .groupBy(folders.id)
      .$dynamic();
  }

  private async write<T>(pathForConflict: string | null, work: (tx: Transaction) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(work);
    } catch (error) {
      if (pathForConflict !== null && isUniqueViolation(error)) throw new FolderAlreadyExistsException(pathForConflict, error);
      if (isRetryableTransactionError(error)) throw new ConcurrentModificationException('The folder');
      throw error;
    }
  }
}
