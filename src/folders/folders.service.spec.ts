import { Test } from '@nestjs/testing';
import { NotesService } from '../notes/notes.service.js';
import { FolderNotFoundException, InvalidFolderOperationException } from './folders.errors.js';
import { type FolderWithCount, FoldersRepository } from './folders.repository.js';
import { FoldersService } from './folders.service.js';

const folder = (path: string, id = 2): FolderWithCount => ({ id, path, noteCount: 0, createdAt: new Date('2026-11-28T10:00:00Z') });

describe('FoldersService', () => {
  let service: FoldersService;
  const repository = { list: vi.fn(), findById: vi.fn(), findByPath: vi.fn(), create: vi.fn(), move: vi.fn(), delete: vi.fn() };
  const notes = { listInFolder: vi.fn(), reorder: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [FoldersService, { provide: FoldersRepository, useValue: repository }, { provide: NotesService, useValue: notes }],
    }).compile();
    service = moduleRef.get(FoldersService);
  });

  it('builds the new path from name and parent', async () => {
    repository.findById.mockResolvedValue(folder('Projects/2026'));
    await service.update(2, { name: '2027' });
    expect(repository.move).toHaveBeenLastCalledWith(2, 'Projects/2026', 'Projects/2027');
    await service.update(2, { parent: '' });
    expect(repository.move).toHaveBeenLastCalledWith(2, 'Projects/2026', '2026');
    await service.update(2, { parent: 'Archive/Old', name: 'P' });
    expect(repository.move).toHaveBeenLastCalledWith(2, 'Projects/2026', 'Archive/Old/P');
  });

  it('does nothing when the path does not change', async () => {
    repository.findById.mockResolvedValue(folder('Projects'));
    await service.update(2, { name: 'Projects', parent: '' });
    expect(repository.move).not.toHaveBeenCalled();
  });

  it('refuses to move a folder into itself, and to touch the root', async () => {
    repository.findById.mockResolvedValue(folder('A'));
    await expect(service.update(2, { parent: 'A/B' })).rejects.toBeInstanceOf(InvalidFolderOperationException);

    repository.findById.mockResolvedValue(folder('', 1));
    await expect(service.update(1, { name: 'x' })).rejects.toBeInstanceOf(InvalidFolderOperationException);
    await expect(service.remove(1, true)).rejects.toBeInstanceOf(InvalidFolderOperationException);
    expect(repository.move).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('lets a sibling whose name starts the same pass (A → AB is not "into itself")', async () => {
    repository.findById.mockResolvedValue(folder('A'));
    await service.update(2, { parent: 'AB' });
    expect(repository.move).toHaveBeenCalledWith(2, 'A', 'AB/A');
  });

  it('answers FolderNotFound for an unknown id', async () => {
    repository.findById.mockResolvedValue(undefined);
    await expect(service.listNotes(9, { limit: 10 })).rejects.toBeInstanceOf(FolderNotFoundException);
    await expect(service.reorderNotes(9, [])).rejects.toBeInstanceOf(FolderNotFoundException);
  });
});
