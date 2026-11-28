import { type AnyColumn, inArray, or, sql } from 'drizzle-orm';
import type { Transaction } from './database.js';
import { folders, ROOT_FOLDER_PATH } from './schema.js';

/** `A/B/C` → `['A', 'A/B', 'A/B/C']`; the root has none. */
export function folderAndAncestors(path: string): string[] {
  if (path === ROOT_FOLDER_PATH) return [];
  const segments = path.split('/');
  return segments.map((_, i) => segments.slice(0, i + 1).join('/'));
}

export function parentOf(path: string): string | null {
  if (path === ROOT_FOLDER_PATH) return null;
  const slash = path.lastIndexOf('/');
  return slash === -1 ? ROOT_FOLDER_PATH : path.slice(0, slash);
}

export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** `path` and its ancestors; the root alone for the root. */
function chainOf(path: string): string[] {
  return path === ROOT_FOLDER_PATH ? [ROOT_FOLDER_PATH] : folderAndAncestors(path);
}

/**
 * Locks `path`, its ancestors and `alsoLock` in one ordered call, then creates whichever of `path` and its
 * ancestors are missing, like `mkdir -p` (and like Obsidian when a note is moved to a new path). Locking the
 * ancestors first means a concurrent rename of one of them can't leave the new folder under the old prefix.
 * Returns the locked paths that already existed.
 */
export async function lockAndEnsureFolders(tx: Transaction, path: string, alsoLock: string[] = []): Promise<Set<string>> {
  const existing = await lockFolders(tx, [...chainOf(path), ...alsoLock]);
  await createMissing(tx, path, existing);
  return existing;
}

/**
 * Locks a folder and everything under it, plus `ensureChainOf` and its ancestors, in one call and in the
 * same order as `lockFolders`; then creates whatever is missing of that chain.
 */
export async function lockSubtreeAndEnsure(
  tx: Transaction,
  path: string,
  ensureChainOf: string,
): Promise<{ id: number; path: string }[]> {
  const chain = chainOf(ensureChainOf);
  const rows = await tx
    .select({ id: folders.id, path: folders.path })
    .from(folders)
    .where(or(inSubtree(folders.path, path), inArray(folders.path, chain)))
    .orderBy(sql`${folders.path} collate "C"`)
    .for('update');
  await createMissing(tx, ensureChainOf, new Set(rows.map((r) => r.path)));
  return rows.filter((r) => r.path === path || r.path.startsWith(`${path}/`));
}

/** Locks a folder and everything under it, in the same order as `lockFolders`. */
export async function lockSubtree(tx: Transaction, path: string): Promise<{ id: number; path: string }[]> {
  return tx
    .select({ id: folders.id, path: folders.path })
    .from(folders)
    .where(inSubtree(folders.path, path))
    .orderBy(sql`${folders.path} collate "C"`)
    .for('update');
}

async function createMissing(tx: Transaction, path: string, existing: Set<string>): Promise<void> {
  const missing = chainOf(path).filter((p) => !existing.has(p));
  if (missing.length === 0) return;
  await tx
    .insert(folders)
    .values(missing.map((p) => ({ path: p })))
    .onConflictDoNothing({ target: folders.path });
}

/** `column` is `path` or below it. `starts_with` avoids LIKE's wildcards in folder names (`_`, `%`). */
export function inSubtree(column: AnyColumn, path: string) {
  return sql`(${column} = ${path} or starts_with(${column}, ${`${path}/`}))`;
}

/**
 * Locks folder rows for the rest of the transaction. Every write that changes note positions in a folder
 * holds that folder's lock, which is what keeps positions dense and unique. Locks are always taken in path
 * order, so two transactions locking the same folders can't deadlock. Returns the paths that exist.
 */
export async function lockFolders(tx: Transaction, paths: string[]): Promise<Set<string>> {
  const wanted = [...new Set(paths)].sort();
  if (wanted.length === 0) return new Set();
  const rows = await tx
    .select({ path: folders.path })
    .from(folders)
    .where(inArray(folders.path, wanted))
    .orderBy(sql`${folders.path} collate "C"`)
    .for('update');
  return new Set(rows.map((r) => r.path));
}
