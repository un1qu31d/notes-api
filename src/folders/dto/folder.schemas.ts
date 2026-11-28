import { z } from 'zod';
import { nameSegment, noteFolderSchema } from '../../notes/dto/note.schemas.js';

export const folderIdSchema = z.coerce.number().int().positive().max(2_147_483_647);

const nonRootFolderPath = noteFolderSchema.refine((p) => p !== '', 'The vault root already exists');

export const createFolderSchema = z
  .strictObject({
    /** Vault-relative, e.g. `Projects/2026`. Missing parent folders are created too. */
    path: nonRootFolderPath,
  })
  .meta({ id: 'CreateFolder' });
export type CreateFolderDto = z.output<typeof createFolderSchema>;

/** Rename (`name`), move (`parent`, `''` for the root), or both. Subfolders and notes move along. */
export const updateFolderSchema = z
  .strictObject({
    name: nameSegment,
    parent: noteFolderSchema,
  })
  .partial()
  .refine((v) => v.name !== undefined || v.parent !== undefined, 'Provide name, parent or both')
  .meta({ id: 'UpdateFolder' });
export type UpdateFolderDto = z.output<typeof updateFolderSchema>;

export const deleteFolderQuerySchema = z.strictObject({
  /** Also delete every subfolder and note inside. Without it, only an empty folder can be deleted. */
  recursive: z.stringbool().default(false),
});
export type DeleteFolderQueryDto = z.output<typeof deleteFolderQuerySchema>;

export const folderResponseSchema = z
  .object({
    id: z.number().int(),
    /** `''` is the vault root. */
    path: z.string(),
    name: z.string(),
    /** `null` for the root, `''` for folders directly in it. */
    parent: z.string().nullable(),
    /** Notes directly in this folder (not in subfolders). */
    noteCount: z.number().int(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Folder' });
export type FolderResponseDto = z.infer<typeof folderResponseSchema>;

export const folderListResponseSchema = z.object({ items: z.array(folderResponseSchema) }).meta({ id: 'FolderList' });
export type FolderListResponseDto = z.infer<typeof folderListResponseSchema>;
