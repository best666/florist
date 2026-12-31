import type { PlantStatus, RecordActionType } from '../enums'

/** 识别置信度。 */
export type IdentifyConfidence = 'high' | 'medium' | 'low'

/** 识别来源通道；none 表示全部通道失败。 */
export type IdentifySource = 'baidu' | 'qwen-vl' | 'plant-id' | 'none'

/** 识别候选品种。 */
export interface IdentifyCandidate {
  readonly name: string
  /** 0–1，按降序排列。 */
  readonly score: number
}

/** 养护要点摘要。 */
export interface CareSummary {
  readonly light: string
  readonly watering: string
  readonly fertilizing: string
  readonly notes: string
}

/**
 * POST /ai/identify-plant 响应。
 */
export interface IdentifyPlantResult {
  readonly identified: boolean
  readonly speciesName: string
  readonly commonNames: ReadonlyArray<string>
  readonly confidence: IdentifyConfidence
  /** 最多 3 个，按 score 降序。 */
  readonly candidates: ReadonlyArray<IdentifyCandidate>
  /** 未识别到时为 null。 */
  readonly careSummary: CareSummary | null
  readonly source: IdentifySource
}

/**
 * 天气快照（Open-Meteo）。字段冻结：无夜温、无风力、无降水概率。
 */
export interface WeatherSnapshot {
  readonly cityName: string
  readonly weatherText: string
  readonly temperature: number
  readonly tempMin: number
  readonly tempMax: number
  readonly humidity: number
  readonly reportTime: string
}

/** 建议动作类型：RecordActionType 之一或 other。 */
export type PlantAdviceActionType = RecordActionType | 'other'

/** 建议动作。 */
export interface PlantAdviceAction {
  readonly type: PlantAdviceActionType
  /** 动词开头，≤20 字。 */
  readonly label: string
  /** ≤60 字。 */
  readonly detail: string
}

/** 单盆植物的每日建议。 */
export interface DailyAdviceItem {
  readonly flowerId: string
  readonly status: PlantStatus
  /** ≤30 字。 */
  readonly headline: string
  /** 1–3 个。 */
  readonly actions: ReadonlyArray<PlantAdviceAction>
  /** ≤50 字。 */
  readonly reason: string
}

/**
 * POST /ai/daily-advice 响应。weather 为 null 表示未设城市或天气获取失败。
 */
export interface DailyAdviceResponse {
  /** 日期，按 Asia/Shanghai 计算的 YYYY-MM-DD。 */
  readonly date: string
  readonly weather: WeatherSnapshot | null
  readonly items: ReadonlyArray<DailyAdviceItem>
}
