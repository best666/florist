/**
 * 花卉品类枚举，用于植株档案分类。
 */
export enum FlowerCategory {
  Succulent = 'succulent',
  Herbaceous = 'herbaceous',
  Woody = 'woody',
  Hydroponic = 'hydroponic',
  Vine = 'vine',
}

/**
 * 植株摆放位置枚举。
 */
export enum FlowerPlacement {
  IndoorBalcony = 'indoor_balcony',
  OutdoorOpenAir = 'outdoor_open_air',
  IndoorShade = 'indoor_shade',
}

/**
 * 养护难度枚举。
 */
export enum FlowerCareDifficulty {
  Easy = 'easy',
  Medium = 'medium',
  Hard = 'hard',
}

/**
 * 养护记录操作类型枚举。
 */
export enum RecordActionType {
  Watering = 'watering',
  Fertilizing = 'fertilizing',
  Pruning = 'pruning',
  Repotting = 'repotting',
  PestControl = 'pest_control',
  LeafCleaning = 'leaf_cleaning',
  LightAdjustment = 'light_adjustment',
}

/**
 * 植株养护状态枚举。
 */
export enum PlantStatus {
  Normal = 'normal',
  NeedsWater = 'needs_water',
  NeedsFertilizer = 'needs_fertilizer',
  Dormant = 'dormant',
  Abnormal = 'abnormal',
}
