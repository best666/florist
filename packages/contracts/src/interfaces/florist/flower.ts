import type {
  FlowerCareDifficulty,
  FlowerCategory,
  FlowerPlacement,
  PlantStatus,
} from '../enums'
import type { IsoDateTimeString } from './common'

/**
 * 植株档案实体，对应 GET/POST/PATCH /flowers 返回的 flower。
 */
export interface IFlower {
  /** 植株唯一标识，格式 flw-{timestamp}-{random8}。 */
  readonly id: string
  /** 所属用户。 */
  readonly userId: string
  /** 品种名，0–40 字，选填；为空时只显示昵称。 */
  readonly name: string | null
  /** 昵称，必填 1–20 字。 */
  readonly nickname: string
  /** 品类，选填。 */
  readonly category: FlowerCategory | null
  /** 摆放位置，选填。 */
  readonly placement: FlowerPlacement | null
  /** 养护难度，选填。 */
  readonly careDifficulty: FlowerCareDifficulty | null
  /** 当前养护状态，缺省 normal。 */
  readonly careStatus: PlantStatus
  /** 封面图 ID，来自 FlowerImage.id；未设置为 null。 */
  readonly coverImageId: string | null
  /** 封面图地址，由 coverImageId 解析；未设置为 null。 */
  readonly coverUrl: string | null
  /** 入手日期。 */
  readonly purchasedAt: IsoDateTimeString | null
  /** 备注，0–200 字。 */
  readonly note: string | null
  /** 最近浇水时间。 */
  readonly lastWateredAt: IsoDateTimeString | null
  /** 最近施肥时间。 */
  readonly lastFertilizedAt: IsoDateTimeString | null
  /** 创建时间。 */
  readonly createdAt: IsoDateTimeString
  /** 更新时间。 */
  readonly updatedAt: IsoDateTimeString
  /** 软删除标记。 */
  readonly isDeleted: boolean
  /** 删除时间。 */
  readonly deletedAt: IsoDateTimeString | null
}
