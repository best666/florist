import fs from 'node:fs';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  PlantStatus,
  RecordActionType,
  type DailyAdviceItem,
  type DailyAdviceResponse,
  type IdentifyPlantResult,
  type PlantAdviceAction,
  type PlantAdviceActionType,
  type WeatherSnapshot,
} from '@florist/contracts';
import type { Flower, Prisma } from '@prisma/client';
import { RuntimeCacheService } from '../../common/services/runtime-cache.service';
import { formatDateKey, msUntilNextShanghaiDay, seasonOfDateKey } from '../../common/utils/date-key';
import { createEntityId } from '../../common/utils/entity-id';
import { isUniqueConstraintError } from '../../common/utils/prisma-error';
import {
  isUserUploadUrl,
  mimeTypeFromUploadUrl,
  resolveUploadPath,
} from '../../common/utils/uploads';
import { PrismaService } from '../prisma/prisma.service';
import { WeatherService } from '../weather/weather.service';
import { AiAgentClient, type AgentAdvicePlant } from './ai-agent.client';
import { DailyAdviceDto } from './dto/ai.dto';

const IDENTIFY_DAILY_LIMIT_PER_USER = 30;
const ADVICE_BATCH_SIZE = 10;
const ADVICE_RECENT_RECORD_LIMIT = 10;
const VALID_PLANT_STATUS = new Set<string>(Object.values(PlantStatus));
const VALID_ACTION_TYPES = new Set<string>([...Object.values(RecordActionType), 'other']);

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 校验 agent 返回的 items：必须覆盖入参每盆且 flowerId 一一对应；多出、缺失、枚举越界均判失败。
 */
export function parseAdviceItems(payload: unknown, expectedFlowerIds: string[]): DailyAdviceItem[] {
  if (!isObject(payload) || !Array.isArray(payload.items)) {
    throw new Error('agent items 缺失');
  }

  const items = new Map<string, DailyAdviceItem>();
  for (const rawItem of payload.items) {
    if (!isObject(rawItem)) {
      throw new Error('agent item 不是对象');
    }

    const flowerId = rawItem.flowerId;
    const status = rawItem.status;
    const headline = rawItem.headline;
    const reason = rawItem.reason;
    const rawActions = rawItem.actions;
    if (
      typeof flowerId !== 'string'
      || typeof status !== 'string'
      || !VALID_PLANT_STATUS.has(status)
      || typeof headline !== 'string'
      || typeof reason !== 'string'
      || !Array.isArray(rawActions)
      || rawActions.length < 1
      || rawActions.length > 3
    ) {
      throw new Error('agent item 字段不合法');
    }

    const actions: PlantAdviceAction[] = rawActions.map((rawAction) => {
      if (!isObject(rawAction)) {
        throw new Error('agent action 不是对象');
      }

      const type = rawAction.type;
      const label = rawAction.label;
      const detail = rawAction.detail;
      if (
        typeof type !== 'string'
        || !VALID_ACTION_TYPES.has(type)
        || typeof label !== 'string'
        || typeof detail !== 'string'
      ) {
        throw new Error('agent action 字段不合法');
      }

      return { type: type as PlantAdviceActionType, label, detail };
    });

    if (items.has(flowerId)) {
      throw new Error('agent items flowerId 重复');
    }

    items.set(flowerId, { flowerId, status: status as PlantStatus, headline, actions, reason });
  }

  if (items.size !== expectedFlowerIds.length) {
    throw new Error('agent items 数量不匹配');
  }

  return expectedFlowerIds.map((flowerId) => {
    const item = items.get(flowerId);
    if (!item) {
      throw new Error(`agent items 缺少 ${flowerId}`);
    }

    return item;
  });
}

function isValidIdentifyResult(payload: unknown): payload is IdentifyPlantResult {
  return isObject(payload) && typeof payload.identified === 'boolean';
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly userLocks = new Map<string, Promise<unknown>>();

  public constructor(
    private readonly prisma: PrismaService,
    private readonly agentClient: AiAgentClient,
    private readonly weatherService: WeatherService,
    private readonly runtimeCacheService: RuntimeCacheService,
  ) {}

  public async identifyPlant(userId: string, imageUrl: string): Promise<IdentifyPlantResult> {
    if (!isUserUploadUrl(userId, imageUrl)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    const filePath = resolveUploadPath(imageUrl);
    if (!filePath) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    let imageBuffer: Buffer;
    try {
      imageBuffer = await fs.promises.readFile(filePath);
    }
    catch {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    const dateKey = formatDateKey(new Date());
    const usedCount = this.runtimeCacheService.increment(
      `ai-identify:${userId}:${dateKey}`,
      msUntilNextShanghaiDay(),
    );
    if (usedCount > IDENTIFY_DAILY_LIMIT_PER_USER) {
      throw new HttpException(
        { code: 'RATE_LIMITED', message: '今天的识别次数用完了，明天再试或手动填写。' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    try {
      const result = await this.agentClient.identify(imageBuffer.toString('base64'), mimeTypeFromUploadUrl(imageUrl));
      if (!isValidIdentifyResult(result)) {
        throw new Error('agent identify 响应不合法');
      }

      return result;
    }
    catch (error) {
      this.logger.warn(`识别失败 userId=${userId}: ${error instanceof Error ? error.message : String(error)}`);
      throw new HttpException(
        { code: 'AI_IDENTIFY_FAILED', message: '识别服务暂时不可用，稍后重试或手动填写。' },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  public async dailyAdvice(userId: string, dto: DailyAdviceDto): Promise<DailyAdviceResponse> {
    const dateKey = formatDateKey(new Date());
    const flowers = await this.resolveTargetFlowers(userId, dto.flowerIds);

    if (dto.forceRefresh) {
      this.assertRefreshAllowed(flowers, dateKey);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { cityName: true, cityLat: true, cityLng: true },
    });
    const weather: WeatherSnapshot | null = await this.weatherService.getWeatherSnapshot(
      user ?? { cityName: null, cityLat: null, cityLng: null },
      dateKey,
    );

    if (flowers.length === 0) {
      return { date: dateKey, weather, items: [] };
    }

    return this.withUserLock(userId, () => this.generateAdvice(userId, flowers, dateKey, weather, Boolean(dto.forceRefresh)));
  }

  private assertRefreshAllowed(flowers: Flower[], dateKey: string): void {
    for (const flower of flowers) {
      const count = this.runtimeCacheService.increment(
        `ai-advice-refresh:${flower.id}:${dateKey}`,
        msUntilNextShanghaiDay(),
      );
      if (count > 1) {
        throw new HttpException(
          { code: 'RATE_LIMITED', message: '今天的刷新次数用完了，明天再试' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  private async resolveTargetFlowers(userId: string, flowerIds?: string[]): Promise<Flower[]> {
    if (flowerIds && flowerIds.length > 0) {
      const uniqueIds = [...new Set(flowerIds)];
      const flowers = await this.prisma.flower.findMany({
        where: { userId, isDeleted: false, id: { in: uniqueIds } },
      });
      if (flowers.length !== uniqueIds.length) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
      }

      const byId = new Map(flowers.map(flower => [flower.id, flower]));
      return uniqueIds.map(id => byId.get(id)).filter((flower): flower is Flower => flower !== undefined);
    }

    return this.prisma.flower.findMany({
      where: { userId, isDeleted: false },
      orderBy: { updatedAt: 'desc' },
    });
  }

  private async generateAdvice(
    userId: string,
    flowers: Flower[],
    dateKey: string,
    weather: WeatherSnapshot | null,
    forceRefresh: boolean,
  ): Promise<DailyAdviceResponse> {
    const flowerIds = flowers.map(flower => flower.id);
    const cachedRows = await this.prisma.plantDailyAdvice.findMany({
      where: { flowerId: { in: flowerIds }, dateKey },
    });
    const itemsByFlower = new Map<string, DailyAdviceItem>(
      cachedRows.map(row => [row.flowerId, row.payload as unknown as DailyAdviceItem]),
    );

    const missingFlowers = forceRefresh
      ? flowers
      : flowers.filter(flower => !itemsByFlower.has(flower.id));

    if (missingFlowers.length > 0) {
      const plantPayloads = await this.buildPlantPayloads(missingFlowers);
      const generatedItems: DailyAdviceItem[] = [];
      const season = seasonOfDateKey(dateKey);

      for (let offset = 0; offset < plantPayloads.length; offset += ADVICE_BATCH_SIZE) {
        const batch = plantPayloads.slice(offset, offset + ADVICE_BATCH_SIZE);
        let response: unknown;
        try {
          response = await this.agentClient.dailyAdvice({ date: dateKey, season, weather, plants: batch });
        }
        catch (error) {
          this.logger.warn(`每日建议 agent 调用失败 userId=${userId}: ${error instanceof Error ? error.message : String(error)}`);
          throw this.adviceFailed();
        }

        try {
          generatedItems.push(...parseAdviceItems(response, batch.map(plant => plant.flowerId)));
        }
        catch (error) {
          this.logger.warn(`每日建议校验失败 userId=${userId}: ${error instanceof Error ? error.message : String(error)}`);
          throw this.adviceFailed();
        }
      }

      const generatedAt = new Date();
      for (const item of generatedItems) {
        try {
          await this.prisma.plantDailyAdvice.upsert({
            where: { flowerId_dateKey: { flowerId: item.flowerId, dateKey } },
            create: {
              id: createEntityId('adv'),
              flowerId: item.flowerId,
              userId,
              dateKey,
              payload: item as unknown as Prisma.InputJsonValue,
              generatedAt,
            },
            update: {
              payload: item as unknown as Prisma.InputJsonValue,
              generatedAt,
            },
          });
          itemsByFlower.set(item.flowerId, item);
        }
        catch (error) {
          if (!isUniqueConstraintError(error)) {
            throw error;
          }

          // 并发写入冲突：读取已写入的 payload 返回
          const existing = await this.prisma.plantDailyAdvice.findUnique({
            where: { flowerId_dateKey: { flowerId: item.flowerId, dateKey } },
          });
          if (existing) {
            itemsByFlower.set(item.flowerId, existing.payload as unknown as DailyAdviceItem);
          }
        }
      }
    }

    const items = flowerIds
      .map(flowerId => itemsByFlower.get(flowerId))
      .filter((item): item is DailyAdviceItem => item !== undefined);

    return { date: dateKey, weather, items };
  }

  private async buildPlantPayloads(flowers: Flower[]): Promise<AgentAdvicePlant[]> {
    const payloads: AgentAdvicePlant[] = [];
    for (const flower of flowers) {
      const records = await this.prisma.careRecord.findMany({
        where: { flowerId: flower.id },
        orderBy: { createdAt: 'desc' },
        take: ADVICE_RECENT_RECORD_LIMIT,
        select: { actionType: true, note: true, createdAt: true },
      });
      payloads.push({
        flowerId: flower.id,
        name: flower.name,
        nickname: flower.nickname,
        category: flower.category,
        placement: flower.placement,
        careDifficulty: flower.careDifficulty,
        careStatus: flower.careStatus,
        note: flower.note,
        purchasedAt: iso(flower.purchasedAt),
        lastWateredAt: iso(flower.lastWateredAt),
        lastFertilizedAt: iso(flower.lastFertilizedAt),
        records: records.map(record => ({
          actionType: record.actionType,
          note: record.note,
          createdAt: record.createdAt.toISOString(),
        })),
      });
    }

    return payloads;
  }

  private async withUserLock<T>(userId: string, task: () => Promise<T>): Promise<T> {
    while (this.userLocks.has(userId)) {
      await this.userLocks.get(userId)?.catch(() => undefined);
    }

    const run = task();
    const tracked: Promise<unknown> = run
      .finally(() => {
        if (this.userLocks.get(userId) === tracked) {
          this.userLocks.delete(userId);
        }
      })
      // 锁只关心何时结束；task 的失败由调用方 await run 处理，这里吞掉以免未处理的 rejection 让进程退出
      .catch(() => undefined);
    this.userLocks.set(userId, tracked);

    return run;
  }

  private adviceFailed(): HttpException {
    return new HttpException(
      { code: 'AI_ADVICE_FAILED', message: '今日建议未生成，稍后再试' },
      HttpStatus.BAD_GATEWAY,
    );
  }
}
