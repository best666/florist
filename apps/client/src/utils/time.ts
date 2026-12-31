import { PlantStatus, type DailyAdviceItem } from '@florist/contracts'

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 05:00–11:59 早上好；12:00–17:59 下午好；18:00–04:59 晚上好。 */
export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) {
    return '早上好'
  }

  if (hour >= 12 && hour < 18) {
    return '下午好'
  }

  return '晚上好'
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function dayDiff(later: Date, earlier: Date): number {
  return Math.round((startOfDay(later) - startOfDay(earlier)) / 86400000)
}

/** 卡片最近浇水：今天浇过 / 昨天浇过 / N 天前浇过（2–7 天）/ M月D日浇过 / YYYY年M月D日浇过 / 还没浇过。 */
export function formatWateredText(lastWateredAt: string | null, now: Date = new Date()): string {
  if (!lastWateredAt) {
    return '还没浇过'
  }

  const wateredAt = new Date(lastWateredAt)
  if (Number.isNaN(wateredAt.getTime())) {
    return '还没浇过'
  }

  const diff = dayDiff(now, wateredAt)
  if (diff <= 0) {
    return '今天浇过'
  }

  if (diff === 1) {
    return '昨天浇过'
  }

  if (diff <= 7) {
    return `${diff} 天前浇过`
  }

  if (wateredAt.getFullYear() === now.getFullYear()) {
    return `${wateredAt.getMonth() + 1}月${wateredAt.getDate()}日浇过`
  }

  return `${wateredAt.getFullYear()}年${wateredAt.getMonth() + 1}月${wateredAt.getDate()}日浇过`
}

/** 养护记录时间线：今天 HH:mm / 昨天 HH:mm / M月D日 HH:mm / YYYY年M月D日 HH:mm。 */
export function formatTimelineTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }

  const hm = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  const diff = dayDiff(now, date)
  if (diff <= 0) {
    return `今天 ${hm}`
  }

  if (diff === 1) {
    return `昨天 ${hm}`
  }

  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日 ${hm}`
  }

  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${hm}`
}

/** 详情元信息入手日期：YYYY-MM-DD。 */
export function formatDateOnly(iso: string | null): string {
  if (!iso) {
    return ''
  }

  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function formatDateYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function formatTimeHM(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/** 「今日」卡摘要：n 盆需要浇水，n 盆需要施肥，n 盆状态异常，去看看。 */
export function summarizeToday(items: ReadonlyArray<DailyAdviceItem>): string {
  let needsWater = 0
  let needsFertilizer = 0
  let abnormal = 0
  for (const item of items) {
    if (item.status === PlantStatus.NeedsWater) {
      needsWater += 1
    }
    else if (item.status === PlantStatus.NeedsFertilizer) {
      needsFertilizer += 1
    }
    else if (item.status === PlantStatus.Abnormal) {
      abnormal += 1
    }
  }

  const parts: string[] = []
  if (needsWater > 0) {
    parts.push(`${needsWater} 盆需要浇水`)
  }
  if (needsFertilizer > 0) {
    parts.push(`${needsFertilizer} 盆需要施肥`)
  }
  if (abnormal > 0) {
    parts.push(`${abnormal} 盆状态异常，去看看`)
  }

  return parts.length > 0 ? parts.join('，') : '今天没有待办'
}
