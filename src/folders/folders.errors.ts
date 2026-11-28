import { HttpStatus } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-response.schema.js';

export class FolderNotFoundException extends AppException {
  constructor(readonly folderId: number) {
    super(ErrorCode.FOLDER_NOT_FOUND, `Folder ${folderId} not found`, HttpStatus.NOT_FOUND);
  }
}

export class FolderAlreadyExistsException extends AppException {
  constructor(
    readonly folderPath: string,
    cause?: unknown,
  ) {
    super(ErrorCode.FOLDER_ALREADY_EXISTS, `A folder already exists at "${folderPath}"`, HttpStatus.CONFLICT, undefined, {
      cause,
    });
  }
}

export class FolderNotEmptyException extends AppException {
  constructor(folderPath: string, notes: number, subfolders: number) {
    super(
      ErrorCode.FOLDER_NOT_EMPTY,
      `Folder "${folderPath}" contains ${notes} note(s) and ${subfolders} subfolder(s); pass recursive=true to delete them too`,
      HttpStatus.CONFLICT,
    );
  }
}

export class InvalidFolderOperationException extends AppException {
  constructor(message: string) {
    super(ErrorCode.INVALID_FOLDER_OPERATION, message, HttpStatus.BAD_REQUEST);
  }
}
