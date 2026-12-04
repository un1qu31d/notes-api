/**
 * Applies the SQL migrations in `drizzle/` at deploy time: `node dist/db/migrate.js`.
 * It uses drizzle-orm's runtime migrator, so the server needs no dev dependencies (drizzle-kit) to run it.
 * It shares drizzle-kit's migrations table, so migrations applied with `drizzle-kit migrate` are skipped.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const db = drizzle(process.env.DATABASE_URL);
try {
  await migrate(db, { migrationsFolder: join(import.meta.dirname, '../../drizzle') });
  console.log('Migrations applied');
} finally {
  await db.$client.end();
}
