/**
 * 接口与缓存统一使用 ISO 时间字符串。
 */
export type IsoDateTimeString = string

/**
 * 图片资源，对应记录图片接口返回的键名。
 */
export interface IImageAsset {
  /** 原图地址。 */
  readonly url: string
  /** 压缩后地址，无压缩图为 null。 */
  readonly compressedUrl: string | null
}
