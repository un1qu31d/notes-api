import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { validationExceptionFactory } from './common/errors/app.exception.js';
import type { Env } from './config/env.js';
import { HttpExceptionFilter } from './common/errors/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // PM2 sends SIGINT on every reload: close the database pool and in-flight requests cleanly.
  app.enableShutdownHooks();
  // Served at http://notes.ch1l4v3r7.com/api/: nginx passes /api/ through unchanged, so the app owns the prefix.
  app.setGlobalPrefix('api');
  // Trust nginx on the same host, so req.ip and req.protocol are the client's and not the proxy's.
  app.set('trust proxy', 'loopback');

  // Notes may be up to 1M characters (MAX_CONTENT_LENGTH); Express' default JSON limit is 100 kB.
  app.useBodyParser('json', { limit: '4mb' });
  app.useGlobalPipes(new StandardSchemaValidationPipe({ exceptionFactory: validationExceptionFactory }));
  app.useGlobalFilters(new HttpExceptionFilter());

  const config = new DocumentBuilder()
    .setTitle('Notes API')
    .setDescription('Obsidian-compatible notes')
    .setVersion('1.0')
    .build();
  const documentFactory = () =>
    SwaggerModule.createDocument(app, config, {
      // SDK method names: `notes_create`, `folders_reorderNotes`. The default is `NotesController_create`;
      // the controller prefix stays because both controllers have create, findOne, update, remove.
      operationIdFactory: (controllerKey: string, methodKey: string) =>
        `${controllerKey.replace(/Controller$/, '').toLowerCase()}_${methodKey}`,
    });
  // UI at /api/docs, spec at /api/docs-json (the SDK generates from it).
  SwaggerModule.setup('api/docs', app, documentFactory);

  await app.listen(app.get(ConfigService<Env, true>).get('PORT', { infer: true }));
}
await bootstrap();
