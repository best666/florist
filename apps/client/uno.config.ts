import type { Preset } from 'unocss'
import { presetApplet, presetRemRpx } from 'unocss-applet'
import { defineConfig } from 'unocss'

/**
 * 设计 tokens 落地（见 docs/design/tokens.md）：颜色引用 CSS 变量，不写死 hex。
 */
export default defineConfig({
  presets: [
    presetApplet({}) as Preset,
    presetRemRpx({}) as Preset,
  ],
  theme: {
    colors: {
      'bg': 'var(--color-bg)',
      'card': 'var(--color-card)',
      'primary': 'var(--color-primary)',
      'primary-soft': 'var(--color-primary-soft)',
      'text': 'var(--color-text)',
      'text-secondary': 'var(--color-text-secondary)',
      'divider': 'var(--color-divider)',
      'alert': 'var(--color-alert)',
    },
    fontSize: {
      12: ['12px', '1.5'],
      13: ['13px', '1.5'],
      15: ['15px', '1.5'],
      17: ['17px', '1.5'],
      20: ['20px', '1.5'],
      24: ['24px', '1.5'],
    },
    borderRadius: {
      card: '12px',
      control: '8px',
      tag: '999px',
    },
    boxShadow: {
      card: '0 1px 2px rgba(0, 0, 0, .06)',
    },
  },
  shortcuts: {
    'page-shell': 'min-h-full bg-bg text-text px-16px',
    'card-base': 'bg-card rounded-card shadow-card',
    'btn': 'flex items-center justify-center gap-1 rounded-control text-15 font-medium transition-colors duration-150 active:opacity-75 disabled:opacity-50',
    'btn-primary': 'btn bg-primary text-card px-4 h-44px',
    'btn-secondary': 'btn bg-card border border-divider text-text px-4 h-44px',
    'btn-danger': 'btn bg-card border border-divider text-alert px-4 h-44px',
    'btn-text': 'flex items-center justify-center text-15 font-medium text-primary min-h-44px px-2 active:opacity-75',
    'btn-text-alert': 'flex items-center justify-center text-13 font-medium text-alert min-h-44px px-1 active:opacity-75',
    'field-input': 'w-full bg-card border border-divider rounded-control px-3 text-17 text-text min-h-44px leading-normal',
    'field-label': 'block text-13 font-medium text-text mb-1',
    'field-error': 'block text-13 text-alert mt-1',
    'chip': 'flex items-center justify-center rounded-tag px-3 h-36px text-13 font-medium border border-divider bg-card text-text transition-colors duration-150 active:opacity-75',
    'chip-active': 'border-primary bg-primary-soft text-primary',
    'skeleton': 'bg-divider rounded-control',
    'icon-btn': 'flex items-center justify-center w-44px h-44px rounded-tag active:opacity-75',
    'section-title': 'text-17 font-semibold text-text',
    'row-card': 'card-base flex items-center justify-between px-4 min-h-52px',
  },
})
