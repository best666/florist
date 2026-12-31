import { TEXT } from '@/constants/ui-text'
import { getApiBaseUrl } from './env'
import { ApiRequestError, triggerUnauthorized } from './request'
import { getStoredToken } from './storage'

export interface PickedImage {
  previewUrl: string
  size: number
  mimeType: string
  filePath: string
  blob?: Blob
}

export interface UploadedImage {
  url: string
  compressedUrl: string
}

interface UploadPayload {
  code?: string
  message?: string
  url?: string
  compressedUrl?: string
}

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_EDGE = 1024
const JPEG_QUALITY = 0.8

/** 格式与大小前置校验；通过返回 null。 */
export function validatePickedImage(image: PickedImage): string | null {
  if (!ALLOWED_MIME_TYPES.includes(image.mimeType)) {
    return TEXT.common.unsupportedImage
  }

  if (image.size > MAX_IMAGE_BYTES) {
    return TEXT.common.imageTooLarge
  }

  return null
}

export function guessMimeType(filePath: string): string {
  const lower = filePath.toLowerCase()
  if (lower.endsWith('.png')) {
    return 'image/png'
  }

  if (lower.endsWith('.webp')) {
    return 'image/webp'
  }

  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return 'image/jpeg'
  }

  return ''
}

// #ifdef H5
function pickImageH5(): Promise<PickedImage | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/jpeg,image/png,image/webp'
    input.style.display = 'none'
    const cleanup = (): void => {
      input.remove()
    }
    input.onchange = () => {
      const file = input.files && input.files[0]
      cleanup()
      if (!file) {
        resolve(null)
        return
      }

      resolve({
        previewUrl: URL.createObjectURL(file),
        size: file.size,
        mimeType: file.type,
        filePath: '',
        blob: file,
      })
    }
    input.oncancel = () => {
      cleanup()
      resolve(null)
    }
    document.body.appendChild(input)
    input.click()
  })
}
// #endif

// #ifndef H5
function pickImageMp(): Promise<PickedImage | null> {
  return new Promise((resolve) => {
    uni.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const file = res.tempFiles?.[0]
        if (!file) {
          resolve(null)
          return
        }

        resolve({
          previewUrl: file.tempFilePath,
          size: file.size,
          mimeType: guessMimeType(file.tempFilePath),
          filePath: file.tempFilePath,
        })
      },
      fail: () => resolve(null),
    })
  })
}
// #endif

/** 拍照或选图；取消返回 null。 */
export function pickImage(): Promise<PickedImage | null> {
  // #ifdef H5
  return pickImageH5()
  // #endif
  // #ifndef H5
  return pickImageMp()
  // #endif
}

// #ifdef H5
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image load failed'))
    image.src = src
  })
}

async function compressImageH5(image: PickedImage): Promise<PickedImage> {
  try {
    const element = await loadImageElement(image.previewUrl)
    const maxEdge = Math.max(element.naturalWidth, element.naturalHeight)
    const scale = maxEdge > MAX_EDGE ? MAX_EDGE / maxEdge : 1
    const width = Math.max(Math.round(element.naturalWidth * scale), 1)
    const height = Math.max(Math.round(element.naturalHeight * scale), 1)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (context) {
      context.drawImage(element, 0, 0, width, height)
    }
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) {
      return image
    }

    return {
      previewUrl: URL.createObjectURL(blob),
      size: blob.size,
      mimeType: 'image/jpeg',
      filePath: '',
      blob,
    }
  }
  catch {
    return image
  }
}
// #endif

// #ifndef H5
async function compressImageMp(image: PickedImage): Promise<PickedImage> {
  const info = await new Promise<{ width: number, height: number } | null>((resolve) => {
    uni.getImageInfo({
      src: image.filePath,
      success: res => resolve({ width: res.width, height: res.height }),
      fail: () => resolve(null),
    })
  })
  const dims: { compressedWidth?: number, compressedHeight?: number } = {}
  if (info) {
    const maxEdge = Math.max(info.width, info.height)
    if (maxEdge > MAX_EDGE) {
      const scale = MAX_EDGE / maxEdge
      dims.compressedWidth = Math.max(Math.round(info.width * scale), 1)
      dims.compressedHeight = Math.max(Math.round(info.height * scale), 1)
    }
  }
  const compressedPath = await new Promise<string | null>((resolve) => {
    uni.compressImage({
      src: image.filePath,
      quality: 80,
      ...dims,
      success: (res: { tempFilePath: string }) => resolve(res.tempFilePath),
      fail: () => resolve(null),
    } as unknown as UniApp.CompressImageOptions)
  })
  if (!compressedPath) {
    return image
  }

  const size = await new Promise<number>((resolve) => {
    uni.getFileInfo({
      filePath: compressedPath,
      success: (res: { size: number }) => resolve(res.size),
      fail: () => resolve(image.size),
    })
  })

  return { previewUrl: compressedPath, size, mimeType: 'image/jpeg', filePath: compressedPath }
}
// #endif

/** 压缩到长边 ≤1024、JPEG 质量 0.8。 */
export async function compressImage(image: PickedImage): Promise<PickedImage> {
  // #ifdef H5
  return await compressImageH5(image)
  // #endif
  // #ifndef H5
  return await compressImageMp(image)
  // #endif
}

function handleUploadResponse(status: number, payload: UploadPayload): UploadedImage {
  if (status >= 200 && status < 300 && typeof payload.url === 'string' && payload.url.length > 0) {
    return { url: payload.url, compressedUrl: payload.compressedUrl ?? payload.url }
  }

  if (status === 401) {
    triggerUnauthorized()
    throw new ApiRequestError(TEXT.common.loginExpired, 401, 'UNAUTHORIZED')
  }

  const message = typeof payload.message === 'string' && payload.message.length > 0
    ? payload.message
    : TEXT.common.uploadFailed
  throw new ApiRequestError(message, status, payload.code ?? `HTTP_${status}`)
}

// #ifdef H5
async function uploadImageH5(image: PickedImage): Promise<UploadedImage> {
  const base = getApiBaseUrl()
  const token = getStoredToken()
  let blob = image.blob ?? null
  if (!blob) {
    try {
      blob = await (await fetch(image.previewUrl)).blob()
    }
    catch {
      throw new ApiRequestError(TEXT.common.uploadFailed, 0, 'UPLOAD_FAILED')
    }
  }
  const formData = new FormData()
  formData.append('file', blob, 'image.jpg')
  let response: Response
  try {
    response = await fetch(`${base}/image/upload`, {
      method: 'POST',
      headers: token.length > 0 ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    })
  }
  catch {
    throw new ApiRequestError(TEXT.common.networkFailed, 0, 'NETWORK_ERROR')
  }
  const payload = await response.json().catch(() => ({})) as UploadPayload
  return handleUploadResponse(response.status, payload)
}
// #endif

// #ifndef H5
function uploadImageMp(image: PickedImage): Promise<UploadedImage> {
  const base = getApiBaseUrl()
  const token = getStoredToken()
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: `${base}/image/upload`,
      filePath: image.filePath,
      name: 'file',
      header: token.length > 0 ? { Authorization: `Bearer ${token}` } : {},
      success: (res) => {
        let payload: UploadPayload = {}
        try {
          payload = JSON.parse(res.data) as UploadPayload
        }
        catch {
          payload = {}
        }
        try {
          resolve(handleUploadResponse(res.statusCode, payload))
        }
        catch (error) {
          reject(error)
        }
      },
      fail: () => reject(new ApiRequestError(TEXT.common.networkFailed, 0, 'NETWORK_ERROR')),
    })
  })
}
// #endif

/** 上传到 POST /image/upload（multipart 字段 file）。 */
export async function uploadImage(image: PickedImage): Promise<UploadedImage> {
  // #ifdef H5
  return await uploadImageH5(image)
  // #endif
  // #ifndef H5
  return await uploadImageMp(image)
  // #endif
}
