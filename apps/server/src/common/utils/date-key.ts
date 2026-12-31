import { createHash } from 'node:crypto';

/**
 * dateKey 一律按 Asia/Shanghai（UTC+8）的 YYYY-MM-DD 计算，不依赖容器时区。
 */
const SHANGHAI_TIME_ZONE = 'Asia/Shanghai';
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

export function formatDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SHANGHAI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatMonthKey(date: Date): string {
  return formatDateKey(date).slice(0, 7).replace('-', '');
}

/** 到下一个上海零点（dateKey 切换时）的毫秒数，用于进程内每日计数 TTL。 */
export function msUntilNextShanghaiDay(date: Date = new Date()): number {
  const [year, month, day] = formatDateKey(date).split('-').map(part => Number.parseInt(part, 10));
  const nextDayStartUtcMs = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0) + 24 * 60 * 60 * 1000 - SHANGHAI_OFFSET_MS;
  return Math.max(nextDayStartUtcMs - date.getTime(), 1000);
}

export function seasonOfDateKey(dateKey: string): string {
  const month = Number.parseInt(dateKey.slice(5, 7), 10);
  if (month >= 3 && month <= 5) {
    return '春季';
  }

  if (month >= 6 && month <= 8) {
    return '夏季';
  }

  if (month >= 9 && month <= 11) {
    return '秋季';
  }

  return '冬季';
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
