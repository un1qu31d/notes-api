import { z } from 'zod';

/** Machine-readable error codes. Clients switch on `code`, never on `message`. */
export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  NOTE_NOT_FOUND: 'NOTE_NOT_FOUND',
  NOTE_ALREADY_EXISTS: 'NOTE_ALREADY_EXISTS',
  /** The note ids sent to reorder a folder aren't exactly the folder's notes (the client's view is stale). */
  NOTE_ORDER_MISMATCH: 'NOTE_ORDER_MISMATCH',
  FOLDER_NOT_FOUND: 'FOLDER_NOT_FOUND',
  FOLDER_ALREADY_EXISTS: 'FOLDER_ALREADY_EXISTS',
  FOLDER_NOT_EMPTY: 'FOLDER_NOT_EMPTY',
  /** Renaming or deleting the vault root, or moving a folder into itself. */
  INVALID_FOLDER_OPERATION: 'INVALID_FOLDER_OPERATION',
  /** Another request changed the same data meanwhile; retrying is safe. */
  CONCURRENT_MODIFICATION: 'CONCURRENT_MODIFICATION',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const errorIssueSchema = z.object({
  /** Dotted path of the offending field, e.g. `content` or `frontmatter.tags.0`; empty for the whole value. */
  path: z.string(),
  message: z.string(),
});
export type ErrorIssue = z.infer<typeof errorIssueSchema>;

/** The one error body every endpoint answers with. */
export const errorResponseSchema = z
  .object({
    statusCode: z.number().int(),
    code: z.enum(ErrorCode),
    message: z.string(),
    issues: z.array(errorIssueSchema).optional(),
    path: z.string(),
    timestamp: z.iso.datetime(),
  })
  .meta({ id: 'ErrorResponse' });
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
