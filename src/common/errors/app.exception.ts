import { HttpException, HttpStatus } from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { ErrorCode, type ErrorIssue } from './error-response.schema.js';

/**
 * Base for every error the app throws on purpose. It's an `HttpException`, so Nest
 * and the global filter treat it as a client-facing error, and it carries a typed code.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    status: HttpStatus,
    readonly issues?: ErrorIssue[],
    options?: { cause?: unknown },
  ) {
    super({ code, message, issues }, status, options);
  }
}

export class ValidationException extends AppException {
  constructor(issues: ErrorIssue[], code: ErrorCode = ErrorCode.VALIDATION_FAILED) {
    super(code, 'Request validation failed', HttpStatus.BAD_REQUEST, issues);
  }
}

export function issuePath(path: StandardSchemaV1.Issue['path']): string {
  return (path ?? []).map((segment) => String(typeof segment === 'object' ? segment.key : segment)).join('.');
}

/** `exceptionFactory` for `StandardSchemaValidationPipe`: structured issues instead of joined strings. */
export function validationExceptionFactory(issues: readonly StandardSchemaV1.Issue[]): ValidationException {
  return new ValidationException(issues.map((issue) => ({ path: issuePath(issue.path), message: issue.message })));
}
