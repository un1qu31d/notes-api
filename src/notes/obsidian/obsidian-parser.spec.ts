import { FrontmatterError, parseObsidianNote } from './obsidian-parser.js';

describe('parseObsidianNote', () => {
  it('parses YAML properties and returns the body after them', () => {
    const note = parseObsidianNote(
      ['---', 'tags: [Project, "#work/q4"]', 'aliases:', '  - Roadmap', 'rating: 4', 'due: 2026-12-01', 'done: false', '---', '# Body', ''].join('\n'),
    );
    expect(note.frontmatter).toEqual({
      tags: ['Project', '#work/q4'],
      aliases: ['Roadmap'],
      rating: 4,
      due: '2026-12-01', // core schema: dates stay strings, as Obsidian shows them
      done: false,
    });
    expect(note.body).toBe('# Body\n');
    expect(note.tags).toEqual(['project', 'work/q4']);
    expect(note.aliases).toEqual(['Roadmap']);
  });

  it('accepts comma-separated tags, CRLF line endings, a BOM and empty properties', () => {
    expect(parseObsidianNote('﻿---\r\ntags: a, b\r\n---\r\ntext').tags).toEqual(['a', 'b']);
    expect(parseObsidianNote('---\n---\nhello')).toMatchObject({ frontmatter: {}, body: 'hello' });
  });

  it('treats content without a leading --- block as plain Markdown', () => {
    const note = parseObsidianNote('Intro\n---\nkey: value\n---\n');
    expect(note.frontmatter).toEqual({});
    expect(note.body).toBe('Intro\n---\nkey: value\n---\n');
  });

  it('extracts inline tags, skipping headings, numbers, URLs, code and comments', () => {
    const note = parseObsidianNote(
      [
        '# Heading',
        'Text #Idea and #nested/tag/ (#paren) #2026 #y2026',
        'https://example.com/#anchor',
        '`#inline-code`',
        '```',
        '#in-fence [[Not a link]]',
        '```',
        '%% #in-comment %%',
        '#idea again',
      ].join('\n'),
    );
    expect(note.tags).toEqual(['idea', 'nested/tag', 'paren', 'y2026']);
    expect(note.links).toEqual([]);
  });

  it('extracts wikilinks with headings, block refs, aliases and embeds', () => {
    const note = parseObsidianNote(
      'See [[Roadmap]], [[Projects/Plan.md#Goals|the goals]], [[#Local heading]], [[Daily#^abc123]] and ![[diagram.png]]. Again [[Roadmap]].',
    );
    expect(note.links).toEqual([
      { target: 'Roadmap', subpath: null, alias: null, embed: false },
      { target: 'Projects/Plan', subpath: 'Goals', alias: 'the goals', embed: false },
      { target: '', subpath: 'Local heading', alias: null, embed: false },
      { target: 'Daily', subpath: '^abc123', alias: null, embed: false },
      { target: 'diagram.png', subpath: null, alias: null, embed: true },
    ]);
  });

  it('rejects malformed YAML with the line it is on', () => {
    const parse = () => parseObsidianNote('---\ntitle: ok\nbad: [unclosed\n---\n');
    expect(parse).toThrow(FrontmatterError);
    try {
      parse();
    } catch (error) {
      expect(error).toMatchObject({ line: 3, message: expect.not.stringContaining('at line') });
    }
  });

  it('rejects duplicate keys and non-mapping frontmatter', () => {
    expect(() => parseObsidianNote('---\na: 1\na: 2\n---\n')).toThrow(FrontmatterError);
    expect(() => parseObsidianNote('---\n- just\n- a list\n---\n')).toThrow('must be a YAML mapping');
  });
});
