import { TEXT } from '@/constants/ui-text'

/** 必填昵称：1–20 字。 */
export function validateRequiredNickname(value: string): string | null {
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    return TEXT.addFlower.nicknameRequired
  }

  if (trimmed.length > 20) {
    return TEXT.addFlower.nicknameMax
  }

  return null
}

/** 可选昵称：0–20 字（我的页修改昵称允许清空）。 */
export function validateOptionalNickname(value: string): string | null {
  return value.trim().length > 20 ? TEXT.mine.nicknameMax : null
}

/** 品种名：0–40 字。 */
export function validateFlowerName(value: string): string | null {
  return value.trim().length > 40 ? TEXT.addFlower.nameMax : null
}

/** 备注：0–200 字。 */
export function validateNote(value: string): string | null {
  return value.trim().length > 200 ? TEXT.addFlower.noteMax : null
}

/** 城市名：0–20 字（空串表示清空城市）。 */
export function validateCityName(value: string): string | null {
  return value.trim().length > 20 ? TEXT.mine.cityMax : null
}
