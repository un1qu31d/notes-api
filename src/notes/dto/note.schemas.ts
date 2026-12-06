import { z } from 'zod';
import { FrontmatterError, type FrontmatterValue, parseObsidianNote } from '../obsidian/obsidian-parser.js';

/** Obsidian notes are plain files; 1 MB of Markdown is far past any real note. */
export const MAX_CONTENT_LENGTH = 1_000_000;

// Characters Obsidian refuses in file names (`\ / :` everywhere, the rest on Windows or because they break links).
const FORBIDDEN_NAME_CHARS = /[\\/:*?"<>|#^[\]]/;

/** One file or folder name. */
export const nameSegment = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((s) => !FORBIDDEN_NAME_CHARS.test(s), 'Must not contain any of \\ / : * ? " < > | # ^ [ ]')
  .refine((s) => !s.startsWith('.'), 'Must not start with "."')
  // oxlint-disable-next-line no-control-regex
  .refine((s) => !/[\u0000-\u001f]/.test(s), 'Must not contain control characters');

/** The note's file name without `.md`, which is what `[[wikilinks]]` point at. */
export const noteTitleSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/\.md$/i, ''))
  .pipe(nameSegment);

/** Vault-relative folder, e.g. `Projects/2026`; `""` is the vault root. */
export const noteFolderSchema = z
  .string()
  .trim()
  .max(1024)
  .transform((s) => s.replace(/^\/+|\/+$/g, ''))
  .pipe(
    z.string().refine((s) => s === '' || s.split('/').every((seg) => nameSegment.safeParse(seg).success), {
      message: 'Each folder segment must be a valid Obsidian name (no \\ : * ? " < > | # ^ [ ], no leading ".")',
    }),
  );

/** Raw Obsidian Markdown, optionally starting with a `---` YAML properties block. Parsed while validating. */
export const obsidianContentSchema = z
  .string()
  .max(MAX_CONTENT_LENGTH)
  .transform((raw, ctx) => {
    try {
      return { raw, ...parseObsidianNote(raw) };
    } catch (error) {
      if (!(error instanceof FrontmatterError)) throw error;
      ctx.addIssue({
        code: 'custom',
        message: `Invalid frontmatter${error.line ? ` (line ${error.line})` : ''}: ${error.message}`,
      });
      return z.NEVER;
    }
  });

/** 0-based place in the folder. Past the end means "at the end". Omitted on create: appended. */
export const notePositionSchema = z.number().int().min(0).max(1_000_000);

export const createNoteSchema = z
  .strictObject({
    title: noteTitleSchema,
    folder: noteFolderSchema.default(''),
    // prefault, not default: a default skips the transform, so '' would come out unparsed.
    content: obsidianContentSchema.prefault(''),
    position: notePositionSchema.optional(),
  })
  .meta({ id: 'CreateNote' });
export type CreateNoteDto = z.output<typeof createNoteSchema>;

export const updateNoteSchema = z
  .strictObject({
    title: noteTitleSchema,
    folder: noteFolderSchema,
    content: obsidianContentSchema,
    position: notePositionSchema,
    /** The `updatedAt` the client last saw. If the note changed since, the update is refused with 409. */
    expectedUpdatedAt: z.iso.datetime().transform((s) => new Date(s)),
  })
  .partial()
  .refine((v) => Object.keys(v).filter((k) => k !== 'expectedUpdatedAt').length > 0, 'Provide at least one of title, folder, content or position')
  .meta({ id: 'UpdateNote' });
export type UpdateNoteDto = z.output<typeof updateNoteSchema>;

export const noteIdSchema = z.coerce.number().int().positive().max(2_147_483_647);

export const listNotesQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  /** `nextCursor` from the previous page. */
  cursor: noteIdSchema.optional(),
  folder: noteFolderSchema.optional(),
  tag: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .transform((t) => t.replace(/^#/, '').toLowerCase())
    .optional(),
  /** Case-insensitive match on the title. */
  q: z.string().trim().min(1).max(255).optional(),
  /** Exact, case-insensitive match on the title or one of the aliases. */
  name: z.string().trim().min(1).max(255).optional(),
});
export type ListNotesQueryDto = z.output<typeof listNotesQuerySchema>;

/** Any JSON value a property can hold. Named so generated clients get `FrontmatterValue`, not `__schema0`. */
// Written out rather than z.json(): z.json() recurses through an inner unnamed schema, which would still
// surface as `__schema0`. Naming the lazy schema itself puts the name on the recursive reference.
export const frontmatterValueSchema: z.ZodType<FrontmatterValue> = z
  .lazy(() =>
    z.union([
      z.string(),
      z.number(),
      z.boolean(),
      z.null(),
      z.array(frontmatterValueSchema),
      z.record(z.string(), frontmatterValueSchema),
    ]),
  )
  .meta({ id: 'FrontmatterValue' });

const wikiLinkSchema = z.object({
  target: z.string(),
  subpath: z.string().nullable(),
  alias: z.string().nullable(),
  embed: z.boolean(),
});

export const noteResponseSchema = z
  .object({
    id: z.number().int(),
    title: z.string(),
    folder: z.string(),
    /** Vault-relative file path, e.g. `Projects/Roadmap.md`. */
    path: z.string(),
    /** 0-based order within the folder. */
    position: z.number().int(),
    content: z.string(),
    frontmatter: z.record(z.string(), frontmatterValueSchema),
    tags: z.array(z.string()),
    aliases: z.array(z.string()),
    links: z.array(wikiLinkSchema),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Note' });
export type NoteResponseDto = z.infer<typeof noteResponseSchema>;

export const noteListResponseSchema = z
  .object({
    items: z.array(noteResponseSchema),
    nextCursor: z.number().int().nullable(),
  })
  .meta({ id: 'NoteList' });
export type NoteListResponseDto = z.infer<typeof noteListResponseSchema>;

export const listFolderNotesQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** `nextCursor` from the previous page: the position to continue from. */
  cursor: z.coerce.number().int().min(0).optional(),
});
export type ListFolderNotesQueryDto = z.output<typeof listFolderNotesQuerySchema>;

export const reorderNotesSchema = z
  .strictObject({
    /** Every note in the folder, in the new order. */
    noteIds: z
      .array(z.number().int().positive().max(2_147_483_647))
      .max(10_000)
      .refine((ids) => new Set(ids).size === ids.length, 'Each note id may appear only once'),
  })
  .meta({ id: 'ReorderNotes' });
export type ReorderNotesDto = z.output<typeof reorderNotesSchema>;
