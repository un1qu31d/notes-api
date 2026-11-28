/** Drizzle wraps the driver's error: walk the causes for a PostgreSQL SQLSTATE. */
function hasSqlState(error: unknown, codes: string[]): boolean {
  for (let e = error as { code?: unknown; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (typeof e.code === 'string' && codes.includes(e.code)) return true;
  }
  return false;
}

export const isUniqueViolation = (error: unknown) => hasSqlState(error, ['23505']);
export const isForeignKeyViolation = (error: unknown) => hasSqlState(error, ['23503']);
/** Deadlock or serialization failure: the transaction was rolled back and can be retried. */
export const isRetryableTransactionError = (error: unknown) => hasSqlState(error, ['40P01', '40001']);
