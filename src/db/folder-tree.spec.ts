import { folderAndAncestors, nameOf, parentOf } from './folder-tree.js';

describe('folder paths', () => {
  it('lists a folder and its ancestors, outermost first', () => {
    expect(folderAndAncestors('A/B/C')).toEqual(['A', 'A/B', 'A/B/C']);
    expect(folderAndAncestors('')).toEqual([]);
  });

  it('derives parent and name', () => {
    expect(parentOf('A/B')).toBe('A');
    expect(parentOf('A')).toBe('');
    expect(parentOf('')).toBeNull();
    expect(nameOf('A/B')).toBe('B');
    expect(nameOf('A')).toBe('A');
  });
});
