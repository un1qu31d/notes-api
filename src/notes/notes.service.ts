import { Injectable } from '@nestjs/common';
import { ConcurrentModificationException } from '../common/errors/concurrent-modification.exception.js';
import type { NoteRow } from '../db/schema.js';
import type {
  CreateNoteDto,
  ListFolderNotesQueryDto,
  ListNotesQueryDto,
  NoteListResponseDto,
  NoteResponseDto,
  UpdateNoteDto,
} from './dto/note.schemas.js';
import { NoteNotFoundException, notePath } from './notes.errors.js';
import { type NoteChanges, type NoteContentColumns, NotesRepository } from './notes.repository.js';

type ParsedContent = CreateNoteDto['content'];

@Injectable()
export class NotesService {
  constructor(private readonly repository: NotesRepository) {}

  async create(dto: CreateNoteDto): Promise<NoteResponseDto> {
    const row = await this.repository.create(
      { title: dto.title, folder: dto.folder, ...contentColumns(dto.content) },
      dto.position,
    );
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

  /** A folder's notes in their order. The folder's existence is the caller's to check. */
  async listInFolder(folder: string, query: ListFolderNotesQueryDto): Promise<NoteListResponseDto> {
    const { items, nextCursor } = await this.repository.pageInFolder(folder, query.limit, query.cursor);
    return { items: items.map(toResponse), nextCursor };
  }

  async update(id: number, dto: UpdateNoteDto): Promise<NoteResponseDto> {
    const changes: NoteChanges = {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.folder !== undefined && { folder: dto.folder }),
      ...(dto.content !== undefined && contentColumns(dto.content)),
    };
    const row = await this.repository.update(id, changes, dto.position, dto.expectedUpdatedAt);
    if (!row) throw new NoteNotFoundException(id);
    return toResponse(row);
  }

  async remove(id: number): Promise<void> {
    if (!(await this.repository.delete(id))) throw new NoteNotFoundException(id);
  }

  /** Sets the order of every note in `folder`. */
  async reorder(folder: string, noteIds: number[]): Promise<void> {
    // The caller resolved `folder` from an id; it's only gone now if it was renamed or deleted meanwhile.
    if (!(await this.repository.reorder(folder, noteIds))) throw new ConcurrentModificationException(`Folder "${folder}"`);
  }
}

/** The raw note plus everything derived from it, written together so they never drift apart. */
function contentColumns(content: ParsedContent): NoteContentColumns {
  return {
    content: content.raw,
    frontmatter: content.frontmatter,
    tags: content.tags,
    aliases: content.aliases,
    links: content.links,
  };
}

function toResponse(row: NoteRow): NoteResponseDto {
  return {
    id: row.id,
    title: row.title,
    folder: row.folder,
    path: notePath(row.folder, row.title),
    position: row.position,
    content: row.content,
    frontmatter: row.frontmatter,
    tags: row.tags,
    aliases: row.aliases,
    links: row.links,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
