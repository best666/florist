import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { WeatherSnapshot } from '@florist/contracts';
import type { Prisma } from '@prisma/client';
import { createEntityId } from '../../common/utils/entity-id';
import { PrismaService } from '../prisma/prisma.service';

export interface UserCity {
  cityName: string | null;
  cityLat: number | null;
  cityLng: number | null;
}

export interface GeocodeResult {
  name: string;
  latitude: number;
  longitude: number;
}

interface OpenMeteoForecastResponse {
  current?: {
    time?: unknown;
    temperature_2m?: unknown;
    weather_code?: unknown;
    relative_humidity_2m?: unknown;
  };
  daily?: {
    temperature_2m_max?: unknown;
    temperature_2m_min?: unknown;
  };
}

interface OpenMeteoGeocodingResponse {
  results?: Array<{
    name?: unknown;
    latitude?: unknown;
    longitude?: unknown;
  }>;
}

/** WMO weather code → 中文天气现象（4.5 节映射表）。 */
const WMO_WEATHER_TEXT: Record<number, string> = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '雾',
  51: '毛毛雨',
  53: '毛毛雨',
  55: '毛毛雨',
  56: '冻毛毛雨',
  57: '冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '米雪',
  80: '阵雨',
  81: '阵雨',
  82: '阵雨',
  85: '阵雪',
  86: '阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '雷阵雨伴冰雹',
};

const OPEN_METEO_TIMEOUT_MS = 10_000;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);

  public constructor(private readonly prisma: PrismaService) {}

  /**
   * 城市名 → 经纬度（Open-Meteo 地理编码）。
   * 解析不到抛 400 CITY_NOT_FOUND；上游失败抛 502 GEOCODE_FAILED。
   */
  public async geocodeCity(cityName: string): Promise<GeocodeResult> {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=zh&format=json`;
    let data: OpenMeteoGeocodingResponse;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(OPEN_METEO_TIMEOUT_MS) });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      data = await response.json() as OpenMeteoGeocodingResponse;
    }
    catch (error) {
      this.logger.warn(`城市解析失败 name=${cityName}: ${error instanceof Error ? error.message : String(error)}`);
      throw this.geocodeFailed();
    }

    const result = data.results?.[0];
    if (!result || typeof result.name !== 'string' || result.name.length === 0 || !isFiniteNumber(result.latitude) || !isFiniteNumber(result.longitude)) {
      throw new BadRequestException({ code: 'CITY_NOT_FOUND', message: '没找到这个城市，换个名字试试' });
    }

    return { name: result.name, latitude: result.latitude, longitude: result.longitude };
  }

  /**
   * 按 (cityName, dateKey) 缓存天气快照；未设城市或获取失败返回 null 且不写缓存。
   */
  public async getWeatherSnapshot(user: UserCity, dateKey: string): Promise<WeatherSnapshot | null> {
    if (!user.cityName || user.cityLat === null || user.cityLng === null) {
      return null;
    }

    const cityName = user.cityName;
    const cached = await this.prisma.dailyWeather.findUnique({
      where: { cityName_dateKey: { cityName, dateKey } },
    });
    if (cached) {
      return cached.payload as unknown as WeatherSnapshot;
    }

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${user.cityLat}&longitude=${user.cityLng}&current=temperature_2m,weather_code,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FShanghai&forecast_days=1`;
      const response = await fetch(url, { signal: AbortSignal.timeout(OPEN_METEO_TIMEOUT_MS) });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json() as OpenMeteoForecastResponse;
      const current = data.current;
      const weatherCode = current?.weather_code;
      const tempMaxArr = data.daily?.temperature_2m_max;
      const tempMinArr = data.daily?.temperature_2m_min;
      const weatherText = typeof weatherCode === 'number' ? WMO_WEATHER_TEXT[weatherCode] : undefined;
      if (
        !current
        || typeof weatherCode !== 'number'
        || weatherText === undefined
        || !isFiniteNumber(current.temperature_2m)
        || !isFiniteNumber(current.relative_humidity_2m)
        || typeof current.time !== 'string'
        || !Array.isArray(tempMaxArr)
        || !Array.isArray(tempMinArr)
        || !isFiniteNumber(tempMaxArr[0])
        || !isFiniteNumber(tempMinArr[0])
      ) {
        throw new Error(`响应字段不合法 weather_code=${String(weatherCode)}`);
      }

      const snapshot: WeatherSnapshot = {
        cityName,
        weatherText,
        temperature: Math.round(current.temperature_2m),
        tempMin: Math.round(tempMinArr[0]),
        tempMax: Math.round(tempMaxArr[0]),
        humidity: current.relative_humidity_2m,
        reportTime: current.time,
      };

      const fetchedAt = new Date();
      await this.prisma.dailyWeather.upsert({
        where: { cityName_dateKey: { cityName, dateKey } },
        create: {
          id: createEntityId('wth'),
          cityName,
          dateKey,
          payload: snapshot as unknown as Prisma.InputJsonValue,
          fetchedAt,
        },
        update: {
          payload: snapshot as unknown as Prisma.InputJsonValue,
          fetchedAt,
        },
      });

      return snapshot;
    }
    catch (error) {
      this.logger.warn(`天气获取失败 cityName=${cityName}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  private geocodeFailed(): HttpException {
    return new HttpException(
      { code: 'GEOCODE_FAILED', message: '城市查询失败，稍后再试' },
      HttpStatus.BAD_GATEWAY,
    );
  }
}
