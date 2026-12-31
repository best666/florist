import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import type { UploadedImageFile } from './image.service';
import { ImageService } from './image.service';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

@Controller('image')
export class ImageController {
  public constructor(private readonly imageService: ImageService) {}

  @Post('upload')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  public uploadImage(
    @CurrentUserId() userId: string,
    @UploadedFile() file: UploadedImageFile | undefined,
  ) {
    return this.imageService.upload(userId, file);
  }
}
