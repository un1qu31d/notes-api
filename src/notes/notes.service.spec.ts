import { Test } from '@nestjs/testing';
import type { NoteRow } from '../db/schema.js';
import { createNoteSchema, listNotesQuerySchema, noteResponseSchema, updateNoteSchema } from './dto/note.schemas.js';
import { NoteNotFoundException } from './notes.errors.js';
import { NotesRepository } from './notes.repository.js';
import { NotesService } from './notes.service.js';

const row = (overrides: Partial<NoteRow> = {}): NoteRow => ({
  id: 1,
  title: 'Roadmap',
  folder: 'Projects',
  position: 0,
  content: '',
  frontmatter: {},
  tags: [],
  aliases: [],
  links: [],
  createdAt: new Date('2026-11-28T10:00:00Z'),
  updatedAt: new Date('2026-11-28T10:00:00Z'),
  ...overrides,
});

describe('NotesService', () => {
  let service: NotesService;
  const repository = { create: vi.fn(), findById: vi.fn(), page: vi.fn(), update: vi.fn(), delete: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [NotesService, { provide: NotesRepository, useValue: repository }],
    }).compile();
    service = moduleRef.get(NotesService);
  });

  it('passes the name filter to the repository page', async () => {
    repository.page.mockResolvedValue({ items: [], nextCursor: null });
    await service.list(listNotesQuerySchema.parse({ name: 'Roadmap' }));
    expect(repository.page).toHaveBeenCalledWith(expect.objectContaining({ name: 'Roadmap' }));
  });

  it('passes expectedUpdatedAt to the repository and does not treat it as a change', async () => {
    repository.update.mockResolvedValue(row());
    await service.update(1, updateNoteSchema.parse({ content: 'x', expectedUpdatedAt: '2026-11-28T10:00:00.000Z' }));
    const [, changes, , expected] = repository.update.mock.calls[0];
    expect(changes).not.toHaveProperty('expectedUpdatedAt');
    expect(expected).toEqual(new Date('2026-11-28T10:00:00.000Z'));
  });

  it('stores the raw content with the parts derived from it, and answers a valid NoteResponse', async () => {
    const content = '---\ntags: [plan]\n---\nSee [[Goals]] #q4';
    repository.create.mockImplementation(async (values: Partial<NoteRow>) => row(values));

    const note = await service.create(createNoteSchema.parse({ title: 'Roadmap', folder: 'Projects', content }));

    expect(repository.create).toHaveBeenCalledWith({
      title: 'Roadmap',
      folder: 'Projects',
      content,
      frontmatter: { tags: ['plan'] },
      tags: ['plan', 'q4'],
      aliases: [],
      links: [{ target: 'Goals', subpath: null, alias: null, embed: false }],
    }, undefined);
    expect(noteResponseSchema.parse(note)).toMatchObject({ path: 'Projects/Roadmap.md', content });
  });

  it('only touches the derived columns when the content changes', async () => {
    repository.update.mockResolvedValue(row({ title: 'Renamed' }));
    await service.update(1, updateNoteSchema.parse({ title: 'Renamed' }));
    expect(repository.update).toHaveBeenCalledWith(1, { title: 'Renamed' }, undefined, undefined);
  });

  it('passes the requested position through on create and update', async () => {
    repository.create.mockImplementation(async (values: Partial<NoteRow>) => row(values));
    repository.update.mockResolvedValue(row({ position: 2 }));

    await service.create(createNoteSchema.parse({ title: 'x', position: 3 }));
    await service.update(1, updateNoteSchema.parse({ folder: 'Archive', position: 2 }));

    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'x' }), 3);
    expect(repository.update).toHaveBeenCalledWith(1, { folder: 'Archive' }, 2, undefined);
  });

  it('throws NoteNotFoundException for a missing note on read, update and delete', async () => {
    repository.findById.mockResolvedValue(undefined);
    repository.update.mockResolvedValue(undefined);
    repository.delete.mockResolvedValue(false);

    await expect(service.findOne(7)).rejects.toBeInstanceOf(NoteNotFoundException);
    await expect(service.update(7, { title: 'x' })).rejects.toBeInstanceOf(NoteNotFoundException);
    await expect(service.remove(7)).rejects.toBeInstanceOf(NoteNotFoundException);
  });
});
