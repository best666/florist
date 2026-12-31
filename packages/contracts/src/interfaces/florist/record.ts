import type { RecordActionType } from '../enums'
import type { IImageAsset, IsoDateTimeString } from './common'

/**
 * 养护记录实体，对应 GET/POST /flowers/:id/records 返回的 record。
 */
export interface ICareRecord {
  /** 记录唯一标识，格式 rec-{timestamp}-{random8}。 */
  readonly id: string
  /** 所属用户。 */
  readonly userId: string
  /** 关联植株。 */
  readonly flowerId: string
  /** 养护动作类型。 */
  readonly actionType: RecordActionType
  /** 备注，0–200 字。 */
  readonly note: string | null
  /** 记录图片，最多 1 张。 */
  readonly images: ReadonlyArray<IImageAsset>
  /** 冷却时间，单位分钟；恒为 0，不参与逻辑。 */
  readonly cooldownMinutes: number
  /** 记录时间。 */
  readonly createdAt: IsoDateTimeString
}
