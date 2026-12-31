import type {
  FlowerCareDifficulty,
  FlowerCategory,
  FlowerPlacement,
  IFlower,
  PlantStatus,
} from '@florist/contracts'
import { PlantStatus as PlantStatusEnum } from '@florist/contracts'
import type { CreateFlowerPayload, UpdateFlowerPayload } from '@/api/flowers'
import { formatDateOnly } from './time'

export interface FlowerFormDraft {
  nickname: string
  name: string
  category: FlowerCategory | ''
  placement: FlowerPlacement | ''
  careDifficulty: FlowerCareDifficulty | ''
  careStatus: PlantStatus
  /** YYYY-MM-DD 或空 */
  purchasedAt: string
  note: string
  /** 服务端相对路径 /uploads/... 或空 */
  coverUrl: string
}

export function createEmptyDraft(): FlowerFormDraft {
  return {
    nickname: '',
    name: '',
    category: '',
    placement: '',
    careDifficulty: '',
    careStatus: PlantStatusEnum.Normal,
    purchasedAt: '',
    note: '',
    coverUrl: '',
  }
}

export function draftFromFlower(flower: IFlower): FlowerFormDraft {
  return {
    nickname: flower.nickname,
    name: flower.name ?? '',
    category: flower.category ?? '',
    placement: flower.placement ?? '',
    careDifficulty: flower.careDifficulty ?? '',
    careStatus: flower.careStatus,
    purchasedAt: formatDateOnly(flower.purchasedAt),
    note: flower.note ?? '',
    coverUrl: flower.coverUrl ?? '',
  }
}

export function buildCreatePayload(draft: FlowerFormDraft): CreateFlowerPayload {
  return {
    nickname: draft.nickname.trim(),
    name: draft.name.trim(),
    category: draft.category === '' ? null : draft.category,
    placement: draft.placement === '' ? null : draft.placement,
    careDifficulty: draft.careDifficulty === '' ? null : draft.careDifficulty,
    ...(draft.purchasedAt.length > 0 ? { purchasedAt: draft.purchasedAt } : {}),
    note: draft.note.trim(),
    coverUrl: draft.coverUrl,
  }
}

export function buildUpdatePayload(draft: FlowerFormDraft): UpdateFlowerPayload {
  return {
    ...buildCreatePayload(draft),
    careStatus: draft.careStatus,
  }
}
