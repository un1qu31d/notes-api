import { isStale } from './notes.repository.js';

describe('isStale', () => {
  const t = new Date('2026-12-06T10:00:00.123Z');
  it('is false when no expectation is given', () => expect(isStale(t)).toBe(false));
  it('is false for the same millisecond', () => expect(isStale(t, new Date(t.getTime()))).toBe(false));
  it('is true for any other time', () => expect(isStale(t, new Date(t.getTime() - 1))).toBe(true));
});
