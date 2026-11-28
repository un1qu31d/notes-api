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

export function notePath(folder: string, title: string): string {
  return `${folder ? `${folder}/` : ''}${title}.md`;
}
