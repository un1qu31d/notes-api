import { HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception.js';
import { ErrorCode } from './error-response.schema.js';

export class ConcurrentModificationException extends AppException {
  constructor(what: string) {
    super(ErrorCode.CONCURRENT_MODIFICATION, `${what} was changed by another request; retry`, HttpStatus.CONFLICT);
  }
}
