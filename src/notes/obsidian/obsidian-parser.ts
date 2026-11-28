import { isMap, parseDocument } from 'yaml';

/** JSON-compatible frontmatter value (Obsidian "Properties"). */
export type FrontmatterValue = string | number | boolean | null | FrontmatterValue[] | { [key: string]: FrontmatterValue };
export type Frontmatter = Record<string, FrontmatterValue>;

export interface WikiLink {
  /** Linked note name or path, without `.md` (e.g. `Projects/Roadmap`). */
  target: string;
  /** `[[Note#Heading]]` → `Heading`; `[[Note#^block-id]]` → `^block-id`. */
  subpath: string | null;
  /** `[[Note|shown text]]` → `shown text`. */
  alias: string | null;
  /** `![[...]]` embeds the target instead of linking to it. */
  embed: boolean;
}

export interface ParsedObsidianNote {
  frontmatter: Frontmatter;
  /** Markdown after the frontmatter block. */
  body: string;
  /** Lower-cased, without `#`, from both `tags:` in frontmatter and inline `#tags`. */
  tags: string[];
  aliases: string[];
  links: WikiLink[];
}

export class FrontmatterError extends Error {
  constructor(
    message: string,
    /** 1-based line inside the note's content, when the YAML parser knows it. */
    readonly line?: number,
  ) {
    super(message);
    this.name = 'FrontmatterError';
  }
}

// Obsidian only treats `---` on the very first line as the start of properties.
const FRONTMATTER = /^﻿?---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?^---[ \t]*(?:\r?\n|$)/m;
const FENCED_CODE = /^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1\2[`~]*[ \t]*$|(?![\s\S]))/gm;
const INLINE_CODE = /(`+)[^`\n][\s\S]*?\1/g;
const COMMENT = /%%[\s\S]*?%%|<!--[\s\S]*?-->/g;
// A tag starts after whitespace or line start; it may nest with `/`, and can't be only digits.
const TAG = /(?<=^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gmu;
const WIKILINK = /(!?)\[\[([^[\]|#^\n]*)((?:#[^[\]|\n]*)?)(?:\|([^[\]\n]*))?\]\]/g;

export function parseObsidianNote(content: string): ParsedObsidianNote {
  const { frontmatter, body } = splitFrontmatter(content);
  const searchable = body.replace(FENCED_CODE, '').replace(COMMENT, '').replace(INLINE_CODE, '');

  const tags = unique([...stringList(frontmatter.tags ?? frontmatter.tag), ...matchAll(searchable, TAG, 1)].map(normalizeTag).filter(Boolean));
  const aliases = unique(stringList(frontmatter.aliases ?? frontmatter.alias).map((a) => a.trim()).filter(Boolean));

  const seen = new Set<string>();
  const links: WikiLink[] = [];
  for (const m of searchable.matchAll(WIKILINK)) {
    const target = m[2].trim().replace(/\.md$/i, '');
    const subpath = m[3] ? m[3].slice(1).trim() || null : null;
    if (!target && !subpath) continue;
    const link: WikiLink = { target, subpath, alias: m[4]?.trim() || null, embed: m[1] === '!' };
    const key = JSON.stringify(link);
    if (!seen.has(key)) {
      seen.add(key);
      links.push(link);
    }
  }

  return { frontmatter, body, tags, aliases, links };
}

function splitFrontmatter(content: string): { frontmatter: Frontmatter; body: string } {
  const match = FRONTMATTER.exec(content);
  if (!match || match.index !== 0) return { frontmatter: {}, body: content.replace(/^﻿/, '') };

  const doc = parseDocument(match[1], { schema: 'core', uniqueKeys: true });
  if (doc.errors.length) {
    const [error] = doc.errors;
    // linePos is 1-based within the YAML block; +1 for the opening `---` line.
    const line = error.linePos?.[0]?.line;
    const message = error.message.split('\n')[0].replace(/ at line \d+, column \d+:?$/, '');
    throw new FrontmatterError(message, line === undefined ? undefined : line + 1);
  }
  if (doc.contents !== null && !isMap(doc.contents)) {
    throw new FrontmatterError('Frontmatter must be a YAML mapping of property names to values');
  }

  const value: unknown = doc.toJS({ maxAliasCount: 50 }) ?? {};
  return { frontmatter: toJson(value) as Frontmatter, body: content.slice(match[0].length) };
}

/** Keeps the result storable as JSON (YAML can yield non-finite numbers and other oddities). */
function toJson(value: unknown): FrontmatterValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toJson);
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toJson(v)]));
  }
  return null; // functions and symbols can't come out of YAML; nothing to keep
}

/** Obsidian accepts `tags: a, b`, `tags: [a, b]` and a YAML list. */
function stringList(value: FrontmatterValue | undefined): string[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.flatMap((v) => (v === null || typeof v === 'object' ? [] : [String(v)]));
  if (typeof value === 'object') return [];
  return String(value).split(/[,\s]+/);
}

function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#/, '').replace(/\/+$/, '').toLowerCase();
}

function matchAll(text: string, pattern: RegExp, group: number): string[] {
  return Array.from(text.matchAll(pattern), (m) => m[group]);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
