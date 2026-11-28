import { Module } from '@nestjs/common';
import { NotesController } from './notes.controller.js';
import { NotesRepository } from './notes.repository.js';
import { NotesService } from './notes.service.js';

@Module({
  controllers: [NotesController],
  providers: [NotesService, NotesRepository],
  // FoldersModule lists and reorders a folder's notes through it.
  exports: [NotesService],
})
export class NotesModule {}
