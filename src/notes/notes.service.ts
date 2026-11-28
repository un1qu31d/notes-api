import { Injectable } from '@nestjs/common';
import type { NewNoteRow, NoteRow } from '../db/schema.js';
import type {
  CreateNoteDto,
  ListNotesQueryDto,
  NoteListResponseDto,
  NoteResponseDto,
  UpdateNoteDto,
} from './dto/note.schemas.js';
import { NoteNotFoundException, notePath } from './notes.errors.js';
import { NotesRepository } from './notes.repository.js';

type ParsedContent = CreateNoteDto['content'];

@Injectable()
export class NotesService {
  constructor(private readonly repository: NotesRepository) {}

  async create(dto: CreateNoteDto): Promise<NoteResponseDto> {
    const row = await this.repository.create({ title: dto.title, folder: dto.folder, ...contentColumns(dto.content) });
    return toResponse(row);
  }

  async findOne(id: number): Promise<NoteResponseDto> {
    const row = await this.repository.findById(id);
    if (!row) throw new NoteNotFoundException(id);
    return toResponse(row);
  }

  async list(query: ListNotesQueryDto): Promise<NoteListResponseDto> {
    const { items, nextCursor } = await this.repository.page(query);
    return { items: items.map(toResponse), nextCursor };
  }

  async update(id: number, dto: UpdateNoteDto): Promise<NoteResponseDto> {
    const changes: Partial<NewNoteRow> = {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.folder !== undefined && { folder: dto.folder }),
      ...(dto.content !== undefined && contentColumns(dto.content)),
    };
    const row = await this.repository.update(id, changes);
    if (!row) throw new NoteNotFoundException(id);
    return toResponse(row);
  }

  async remove(id: number): Promise<void> {
    if (!(await this.repository.delete(id))) throw new NoteNotFoundException(id);
  }
}

/** The raw note plus everything derived from it, written together so they never drift apart. */
function contentColumns(content: ParsedContent) {
  return {
    content: content.raw,
    frontmatter: content.frontmatter,
    tags: content.tags,
    aliases: content.aliases,
    links: content.links,
  } satisfies Partial<NewNoteRow>;
}

function toResponse(row: NoteRow): NoteResponseDto {
  return {
    id: row.id,
    title: row.title,
    folder: row.folder,
    path: notePath(row.folder, row.title),
    content: row.content,
    frontmatter: row.frontmatter,
    tags: row.tags,
    aliases: row.aliases,
    links: row.links,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
