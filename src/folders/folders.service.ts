import { Injectable } from '@nestjs/common';
import { ConcurrentModificationException } from '../common/errors/concurrent-modification.exception.js';
import { nameOf, parentOf } from '../db/folder-tree.js';
import { ROOT_FOLDER_PATH } from '../db/schema.js';
import type { ListFolderNotesQueryDto, NoteListResponseDto } from '../notes/dto/note.schemas.js';
import { NotesService } from '../notes/notes.service.js';
import type { FolderListResponseDto, FolderResponseDto, UpdateFolderDto } from './dto/folder.schemas.js';
import { FolderNotFoundException, InvalidFolderOperationException } from './folders.errors.js';
import { type FolderWithCount, FoldersRepository } from './folders.repository.js';

@Injectable()
export class FoldersService {
  constructor(
    private readonly repository: FoldersRepository,
    private readonly notes: NotesService,
  ) {}

  async list(): Promise<FolderListResponseDto> {
    return { items: (await this.repository.list()).map(toResponse) };
  }

  async findOne(id: number): Promise<FolderResponseDto> {
    return toResponse(await this.get(id));
  }

  async create(path: string): Promise<FolderResponseDto> {
    await this.repository.create(path);
    const row = await this.repository.findByPath(path);
    if (!row) throw new ConcurrentModificationException(`Folder "${path}"`);
    return toResponse(row);
  }

  /** Rename and/or move. The subtree and its notes move along; notes keep their order. */
  async update(id: number, dto: UpdateFolderDto): Promise<FolderResponseDto> {
    const folder = await this.get(id);
    if (folder.path === ROOT_FOLDER_PATH) throw new InvalidFolderOperationException('The vault root cannot be renamed or moved');

    const parent = dto.parent ?? parentOf(folder.path) ?? ROOT_FOLDER_PATH;
    const to = parent === ROOT_FOLDER_PATH ? (dto.name ?? nameOf(folder.path)) : `${parent}/${dto.name ?? nameOf(folder.path)}`;
    if (to === folder.path) return toResponse(folder);
    if (to.startsWith(`${folder.path}/`)) {
      throw new InvalidFolderOperationException(`Cannot move "${folder.path}" into its own subfolder "${parent}"`);
    }

    await this.repository.move(id, folder.path, to);
    return this.findOne(id);
  }

  async remove(id: number, recursive: boolean): Promise<void> {
    const folder = await this.get(id);
    if (folder.path === ROOT_FOLDER_PATH) throw new InvalidFolderOperationException('The vault root cannot be deleted');
    if (!(await this.repository.delete(id, folder.path, recursive))) throw new ConcurrentModificationException(`Folder ${id}`);
  }

  async listNotes(id: number, query: ListFolderNotesQueryDto): Promise<NoteListResponseDto> {
    const folder = await this.get(id);
    return this.notes.listInFolder(folder.path, query);
  }

  async reorderNotes(id: number, noteIds: number[]): Promise<void> {
    const folder = await this.get(id);
    await this.notes.reorder(folder.path, noteIds);
  }

  private async get(id: number): Promise<FolderWithCount> {
    const row = await this.repository.findById(id);
    if (!row) throw new FolderNotFoundException(id);
    return row;
  }
}

function toResponse(row: FolderWithCount): FolderResponseDto {
  return {
    id: row.id,
    path: row.path,
    name: nameOf(row.path),
    parent: parentOf(row.path),
    noteCount: row.noteCount,
    createdAt: row.createdAt.toISOString(),
  };
}
