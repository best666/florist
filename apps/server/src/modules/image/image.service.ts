import fs from 'node:fs';
import path from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { createEntityId } from '../../common/utils/entity-id';
import { formatMonthKey } from '../../common/utils/date-key';
import { UPLOAD_ROOT_DIR } from '../../common/utils/uploads';

export interface UploadedImageFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export interface UploadImageResponse {
  url: string;
  compressedUrl: string;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);

@Injectable()
export class ImageService {
  /**
   * 压到长边 ≤1024、JPEG 质量 0.8，存 var/uploads/{userId}/{yyyyMM}/{id}.jpg。
   */
  public async upload(userId: string, file: UploadedImageFile | undefined): Promise<UploadImageResponse> {
    if (!file) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: '图片不能为空' });
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: '只支持 JPG、PNG、WebP 图片' });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: '图片不能超过 5MB' });
    }

    let format: string | undefined;
    try {
      const metadata = await sharp(file.buffer).metadata();
      format = metadata.format;
    }
    catch {
      format = undefined;
    }
    if (!format || !ALLOWED_SHARP_FORMATS.has(format)) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: '只支持 JPG、PNG、WebP 图片' });
    }

    const compressedBuffer = await sharp(file.buffer)
      .rotate()
      .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();

    const monthKey = formatMonthKey(new Date());
    const uploadDir = path.join(UPLOAD_ROOT_DIR, userId, monthKey);
    await fs.promises.mkdir(uploadDir, { recursive: true });
    const fileName = `${createEntityId('fim')}.jpg`;
    await fs.promises.writeFile(path.join(uploadDir, fileName), compressedBuffer);

    const url = `/uploads/${userId}/${monthKey}/${fileName}`;
    return { url, compressedUrl: url };
  }
}
