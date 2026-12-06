import { HttpStatus } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-response.schema.js';

export class NoteNotFoundException extends AppException {
  constructor(readonly noteId: number) {
    super(ErrorCode.NOTE_NOT_FOUND, `Note ${noteId} not found`, HttpStatus.NOT_FOUND);
  }
}

export class NoteAlreadyExistsException extends AppException {
  constructor(
    readonly notePath: string,
    cause?: unknown,
  ) {
    super(ErrorCode.NOTE_ALREADY_EXISTS, `A note already exists at "${notePath}"`, HttpStatus.CONFLICT, undefined, {
      cause,
    });
  }
}

export class NoteOrderMismatchException extends AppException {
  constructor(folder: string, missing: number[], unexpected: number[]) {
    super(
      ErrorCode.NOTE_ORDER_MISMATCH,
      `noteIds must list every note in "${folder || '/'}" exactly once`,
      HttpStatus.CONFLICT,
      [
        ...missing.map((id) => ({ path: 'noteIds', message: `Missing note ${id}` })),
        ...unexpected.map((id) => ({ path: 'noteIds', message: `Note ${id} is not in this folder` })),
      ],
    );
  }
}

/** Not a ConcurrentModificationException: the repository retries those, and a stale write must not be retried. */
export class NoteModifiedException extends AppException {
  constructor(noteId: number, expected: Date) {
    super(ErrorCode.CONCURRENT_MODIFICATION, `Note ${noteId} changed since ${expected.toISOString()}`, HttpStatus.CONFLICT);
  }
}

export function notePath(folder: string, title: string): string {
  return `${folder ? `${folder}/` : ''}${title}.md`;
}
