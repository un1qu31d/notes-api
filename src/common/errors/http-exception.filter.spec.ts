import { NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { z } from 'zod';
import { NoteAlreadyExistsException } from '../../notes/notes.errors.js';
import { validationExceptionFactory } from './app.exception.js';
import { errorResponseSchema } from './error-response.schema.js';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();
  const toBody = (exception: unknown) => errorResponseSchema.parse(filter.toErrorResponse(exception, '/notes'));

  it('keeps the code and issues of an AppException', async () => {
    const result = await z.object({ title: z.string() })['~standard'].validate({ title: 1 });
    const body = toBody(validationExceptionFactory('issues' in result ? (result.issues ?? []) : []));
    expect(body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED', path: '/notes' });
    expect(body.issues).toEqual([{ path: 'title', message: expect.any(String) }]);

    expect(toBody(new NoteAlreadyExistsException('a/b.md'))).toMatchObject({ statusCode: 409, code: 'NOTE_ALREADY_EXISTS' });
  });

  it('maps Nest HttpExceptions by status', () => {
    expect(toBody(new NotFoundException('Cannot GET /x'))).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Cannot GET /x' });
    expect(toBody(new PayloadTooLargeException())).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('hides unexpected errors behind a generic 500', () => {
    const body = toBody(new Error('connection refused to db at 10.0.0.1'));
    expect(body).toMatchObject({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' });
  });
});
