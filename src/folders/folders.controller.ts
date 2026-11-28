import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { errorResponseSchema } from '../common/errors/error-response.schema.js';
import {
  type ListFolderNotesQueryDto,
  listFolderNotesQuerySchema,
  type NoteListResponseDto,
  noteListResponseSchema,
  type ReorderNotesDto,
  reorderNotesSchema,
} from '../notes/dto/note.schemas.js';
import {
  type CreateFolderDto,
  createFolderSchema,
  type DeleteFolderQueryDto,
  deleteFolderQuerySchema,
  folderIdSchema,
  type FolderListResponseDto,
  folderListResponseSchema,
  type FolderResponseDto,
  folderResponseSchema,
  type UpdateFolderDto,
  updateFolderSchema,
} from './dto/folder.schemas.js';
import { FoldersService } from './folders.service.js';

const error = (status: number, description: string) => ({ status, description, standardSchema: errorResponseSchema });

@ApiTags('folders')
@Controller('folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  @ApiResponse({ status: 200, standardSchema: folderListResponseSchema })
  list(): Promise<FolderListResponseDto> {
    return this.folders.list();
  }

  @Post()
  @ApiResponse({ status: 201, standardSchema: folderResponseSchema })
  @ApiResponse(error(400, 'Validation failed'))
  @ApiResponse(error(409, 'A folder already exists at that path'))
  create(@Body({ schema: createFolderSchema }) body: CreateFolderDto): Promise<FolderResponseDto> {
    return this.folders.create(body.path);
  }

  @Get(':id')
  @ApiResponse({ status: 200, standardSchema: folderResponseSchema })
  @ApiResponse(error(404, 'Folder not found'))
  findOne(@Param('id', { schema: folderIdSchema }) id: number): Promise<FolderResponseDto> {
    return this.folders.findOne(id);
  }

  @Patch(':id')
  @ApiResponse({ status: 200, standardSchema: folderResponseSchema })
  @ApiResponse(error(400, 'Validation failed, the root, or a move into its own subfolder'))
  @ApiResponse(error(404, 'Folder not found'))
  @ApiResponse(error(409, 'A folder already exists at the new path'))
  update(
    @Param('id', { schema: folderIdSchema }) id: number,
    @Body({ schema: updateFolderSchema }) body: UpdateFolderDto,
  ): Promise<FolderResponseDto> {
    return this.folders.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiResponse(error(400, 'The vault root cannot be deleted'))
  @ApiResponse(error(404, 'Folder not found'))
  @ApiResponse(error(409, 'Folder not empty (pass recursive=true)'))
  remove(
    @Param('id', { schema: folderIdSchema }) id: number,
    @Query({ schema: deleteFolderQuerySchema }) query: DeleteFolderQueryDto,
  ): Promise<void> {
    return this.folders.remove(id, query.recursive);
  }

  @Get(':id/notes')
  @ApiResponse({ status: 200, description: 'The folder’s notes in their order', standardSchema: noteListResponseSchema })
  @ApiResponse(error(404, 'Folder not found'))
  listNotes(
    @Param('id', { schema: folderIdSchema }) id: number,
    @Query({ schema: listFolderNotesQuerySchema }) query: ListFolderNotesQueryDto,
  ): Promise<NoteListResponseDto> {
    return this.folders.listNotes(id, query);
  }

  @Put(':id/order')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'Reordered' })
  @ApiResponse(error(400, 'Validation failed'))
  @ApiResponse(error(404, 'Folder not found'))
  @ApiResponse(error(409, 'noteIds are not exactly the folder’s notes'))
  reorderNotes(
    @Param('id', { schema: folderIdSchema }) id: number,
    @Body({ schema: reorderNotesSchema }) body: ReorderNotesDto,
  ): Promise<void> {
    return this.folders.reorderNotes(id, body.noteIds);
  }
}
