import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { errorResponseSchema } from '../common/errors/error-response.schema.js';
import {
  type CreateNoteDto,
  createNoteSchema,
  type ListNotesQueryDto,
  listNotesQuerySchema,
  type NoteListResponseDto,
  noteIdSchema,
  noteListResponseSchema,
  type NoteResponseDto,
  noteResponseSchema,
  type UpdateNoteDto,
  updateNoteSchema,
} from './dto/note.schemas.js';
import { NotesService } from './notes.service.js';

const badRequest = { status: 400, description: 'Validation failed', standardSchema: errorResponseSchema } as const;
const notFound = { status: 404, description: 'Note not found', standardSchema: errorResponseSchema } as const;
const conflict = { status: 409, description: 'A note already exists at that path', standardSchema: errorResponseSchema } as const;
const updateConflict = {
  status: 409,
  description: 'A note already exists at that path, or the note changed since expectedUpdatedAt',
  standardSchema: errorResponseSchema,
} as const;

@ApiTags('notes')
@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Post()
  @ApiResponse({ status: 201, standardSchema: noteResponseSchema })
  @ApiResponse(badRequest)
  @ApiResponse(conflict)
  create(@Body({ schema: createNoteSchema }) body: CreateNoteDto): Promise<NoteResponseDto> {
    return this.notes.create(body);
  }

  @Get()
  @ApiResponse({ status: 200, standardSchema: noteListResponseSchema })
  @ApiResponse(badRequest)
  list(@Query({ schema: listNotesQuerySchema }) query: ListNotesQueryDto): Promise<NoteListResponseDto> {
    return this.notes.list(query);
  }

  @Get(':id')
  @ApiResponse({ status: 200, standardSchema: noteResponseSchema })
  @ApiResponse(notFound)
  findOne(@Param('id', { schema: noteIdSchema }) id: number): Promise<NoteResponseDto> {
    return this.notes.findOne(id);
  }

  @Patch(':id')
  @ApiResponse({ status: 200, standardSchema: noteResponseSchema })
  @ApiResponse(badRequest)
  @ApiResponse(notFound)
  @ApiResponse(updateConflict)
  update(
    @Param('id', { schema: noteIdSchema }) id: number,
    @Body({ schema: updateNoteSchema }) body: UpdateNoteDto,
  ): Promise<NoteResponseDto> {
    return this.notes.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiResponse(notFound)
  remove(@Param('id', { schema: noteIdSchema }) id: number): Promise<void> {
    return this.notes.remove(id);
  }
}
