import { createFolderSchema, deleteFolderQuerySchema, updateFolderSchema } from './folder.schemas.js';

describe('folder schemas', () => {
  it('normalizes the path and refuses the root', () => {
    expect(createFolderSchema.parse({ path: '/Projects/2026/' })).toEqual({ path: 'Projects/2026' });
    expect(createFolderSchema.safeParse({ path: '' }).success).toBe(false);
    expect(createFolderSchema.safeParse({ path: 'a/../b' }).success).toBe(false);
  });

  it('takes a name, a parent or both, but not a name with a slash', () => {
    expect(updateFolderSchema.parse({ parent: '' })).toEqual({ parent: '' });
    expect(updateFolderSchema.safeParse({}).success).toBe(false);
    expect(updateFolderSchema.safeParse({ name: 'a/b' }).success).toBe(false);
  });

  it('parses recursive as a real boolean', () => {
    expect(deleteFolderQuerySchema.parse({ recursive: 'false' })).toEqual({ recursive: false });
    expect(deleteFolderQuerySchema.parse({})).toEqual({ recursive: false });
    expect(deleteFolderQuerySchema.parse({ recursive: 'true' })).toEqual({ recursive: true });
  });
});
