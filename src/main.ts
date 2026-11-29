import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { validationExceptionFactory } from './common/errors/app.exception.js';
import { HttpExceptionFilter } from './common/errors/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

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
  SwaggerModule.setup('api', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
