import { createNoteSchema, listNotesQuerySchema, updateNoteSchema } from './note.schemas.js';

describe('note schemas', () => {
  describe('createNoteSchema', () => {
    it('parses the content and defaults folder and content', () => {
      const dto = createNoteSchema.parse({ title: ' Roadmap.md ' });
      expect(dto.title).toBe('Roadmap');
      expect(dto.folder).toBe('');
      expect(dto.content).toMatchObject({ raw: '', frontmatter: {}, tags: [], links: [] });
    });

    it('normalizes the folder', () => {
      expect(createNoteSchema.parse({ title: 'a', folder: '/Projects/2026/' }).folder).toBe('Projects/2026');
    });

    it.each(['a/b', 'a:b', 'a#b', 'a|b', 'a[b]', '.hidden', '', '   '])('rejects the title %j', (title) => {
      expect(createNoteSchema.safeParse({ title }).success).toBe(false);
    });

    it.each(['a//b', '../up', 'a/.git', 'a:b/c'])('rejects the folder %j', (folder) => {
      expect(createNoteSchema.safeParse({ title: 'x', folder }).success).toBe(false);
    });

    it('reports invalid frontmatter on the content field', () => {
      const result = createNoteSchema.safeParse({ title: 'x', content: '---\nbad: [\n---\n' });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({ path: ['content'], message: expect.stringMatching(/^Invalid frontmatter/) });
    });

    it('rejects unknown keys and null', () => {
      expect(createNoteSchema.safeParse({ title: 'x', ownerId: 1 }).success).toBe(false);
      expect(createNoteSchema.safeParse({ title: 'x', content: null }).success).toBe(false);
    });
  });

  describe('updateNoteSchema', () => {
    it('requires at least one field and rejects null', () => {
      expect(updateNoteSchema.safeParse({}).success).toBe(false);
      expect(updateNoteSchema.safeParse({ title: null }).success).toBe(false);
      expect(updateNoteSchema.parse({ folder: '' })).toEqual({ folder: '' });
    });

    it('accepts expectedUpdatedAt as a Date, but not on its own', () => {
      const v = updateNoteSchema.parse({ content: 'x', expectedUpdatedAt: '2026-12-06T10:00:00.123Z' });
      expect(v.expectedUpdatedAt).toEqual(new Date('2026-12-06T10:00:00.123Z'));
      expect(updateNoteSchema.safeParse({ expectedUpdatedAt: '2026-12-06T10:00:00.123Z' }).success).toBe(false);
      expect(updateNoteSchema.safeParse({ content: 'x', expectedUpdatedAt: 'yesterday' }).success).toBe(false);
    });
  });

  describe('listNotesQuerySchema', () => {
    it('coerces numbers from the query string and normalizes the tag', () => {
      expect(listNotesQuerySchema.parse({ limit: '5', cursor: '10', tag: '#Work' })).toEqual({ limit: 5, cursor: 10, tag: 'work' });
      expect(listNotesQuerySchema.parse({}).limit).toBe(20);
      expect(listNotesQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
    });

    it('trims name and rejects an empty one', () => {
      expect(listNotesQuerySchema.parse({ name: '  Roadmap ' }).name).toBe('Roadmap');
      expect(listNotesQuerySchema.safeParse({ name: '' }).success).toBe(false);
    });
  });
});
