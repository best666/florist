/**
 * 颜色 token（与 docs/design/tokens.md、styles/global.css 同步）。
 * 仅用于运行时拼接 SVG 图标等无法使用 CSS 变量的场景；组件样式一律用 UnoCSS token 类。
 */
export const COLORS = {
  bg: '#F7F5F0',
  card: '#FFFFFF',
  primary: '#2E5A43',
  primarySoft: '#E7EEE8',
  text: '#1F2A24',
  textSecondary: '#6B7468',
  divider: '#E5E3DC',
  alert: '#B4552D',
} as const

export type TokenColor = keyof typeof COLORS
