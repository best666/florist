import path from 'node:path';

export const UPLOAD_ROOT_DIR = path.resolve(process.cwd(), 'var/uploads');

const USER_UPLOAD_URL_PATTERN = /^\/uploads\/[A-Za-z0-9_-]+\/\d{6}\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;

/**
 * 按上传目录归属校验：只允许引用当前用户自己上传的文件。
 */
export function isUserUploadUrl(userId: string, url: string): boolean {
  if (!USER_UPLOAD_URL_PATTERN.test(url)) {
    return false;
  }

  return url.startsWith(`/uploads/${userId}/`);
}

export function resolveUploadPath(url: string): string | null {
  if (!url.startsWith('/uploads/')) {
    return null;
  }

  const relativePath = url.slice('/uploads/'.length);
  if (relativePath.includes('..') || relativePath.includes('\\')) {
    return null;
  }

  const resolvedPath = path.resolve(UPLOAD_ROOT_DIR, relativePath);
  if (!resolvedPath.startsWith(`${UPLOAD_ROOT_DIR}${path.sep}`)) {
    return null;
  }

  return resolvedPath;
}

export function mimeTypeFromUploadUrl(url: string): string {
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.endsWith('.png')) {
    return 'image/png';
  }

  if (lowerUrl.endsWith('.webp')) {
    return 'image/webp';
  }

  return 'image/jpeg';
}
