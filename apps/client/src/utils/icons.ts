import { COLORS, type TokenColor } from '@/constants/tokens'

export type IconName =
  | 'leaf'
  | 'plus'
  | 'back'
  | 'user'
  | 'close'
  | 'chevron-right'
  | 'chevron-down'
  | 'check'

const ICON_PATHS: Record<IconName, string[]> = {
  leaf: ['M5 19c0-8 5-13 14-14 0 9-5 14-14 14z', 'M5 19c3-2 6-5 9-9'],
  plus: ['M12 5v14', 'M5 12h14'],
  back: ['M15 5l-7 7 7 7'],
  user: ['M12 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z', 'M4.5 20c1.5-3 4.2-4.5 7.5-4.5s6 1.5 7.5 4.5'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  'chevron-right': ['M9 5l7 7-7 7'],
  'chevron-down': ['M5 9l7 7 7-7'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
}

/** 单色线性 SVG 图标 data URL（H5 与小程序 image 组件通用）。 */
export function buildIconSrc(name: IconName, size: number, color: TokenColor): string {
  const paths = ICON_PATHS[name].map(d => `<path d="${d}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${COLORS[color]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
