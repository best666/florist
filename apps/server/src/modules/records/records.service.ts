import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { RecordActionType, type ICareRecord } from '@florist/contracts';
import type { CareRecord, CareRecordImage } from '@prisma/client';
import { createEntityId } from '../../common/utils/entity-id';
import { isUserUploadUrl } from '../../common/utils/uploads';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRecordDto } from './dto/create-record.dto';

type CareRecordWithImages = CareRecord & { images: CareRecordImage[] };

const DEFAULT_LIST_LIMIT = 50;
const MAX_LIST_LIMIT = 200;
const CREATED_AT_MAX_FUTURE_MS = 5 * 60 * 1000;

function toRecordDto(record: CareRecordWithImages): ICareRecord {
  return {
    id: record.id,
    userId: record.userId,
    flowerId: record.flowerId,
    actionType: record.actionType as RecordActionType,
    note: record.note,
    images: record.images.map(image => ({
      url: image.url,
      compressedUrl: image.compressedUrl,
    })),
    cooldownMinutes: record.cooldownMinutes,
    createdAt: record.createdAt.toISOString(),
  };
}

@Injectable()
export class RecordsService {
  public constructor(private readonly prisma: PrismaService) {}

  public async list(userId: string, flowerId: string, rawLimit?: string): Promise<{ items: ICareRecord[] }> {
    await this.assertOwnedFlower(userId, flowerId, false);

    const parsedLimit = Number.parseInt(rawLimit ?? '', 10);
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.min(parsedLimit, MAX_LIST_LIMIT)
      : DEFAULT_LIST_LIMIT;

    const records = await this.prisma.careRecord.findMany({
      where: { flowerId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { images: true },
    });

    return { items: records.map(toRecordDto) };
  }

  public async create(userId: string, flowerId: string, dto: CreateRecordDto): Promise<{ record: ICareRecord }> {
    await this.assertOwnedFlower(userId, flowerId, true);

    const createdAt = dto.createdAt ? new Date(dto.createdAt) : new Date();
    if (Number.isNaN(createdAt.getTime()) || createdAt.getTime() > Date.now() + CREATED_AT_MAX_FUTURE_MS) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: '时间不能晚于现在' });
    }

    const imageUrl = dto.imageUrl && dto.imageUrl.length > 0 ? dto.imageUrl : null;
    if (imageUrl !== null && !isUserUploadUrl(userId, imageUrl)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    const note = dto.note && dto.note.length > 0 ? dto.note : null;

    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.careRecord.create({
        data: {
          id: createEntityId('rec'),
          userId,
          flowerId,
          actionType: dto.actionType,
          note,
          cooldownMinutes: 0,
          createdAt,
        },
      });

      let image: CareRecordImage | null = null;
      if (imageUrl !== null) {
        image = await tx.careRecordImage.create({
          data: { id: createEntityId('rim'), recordId: created.id, url: imageUrl },
        });
      }

      if (dto.actionType === RecordActionType.Watering || dto.actionType === RecordActionType.Fertilizing) {
        const latest = await tx.careRecord.findFirst({
          where: { flowerId, actionType: dto.actionType },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        });
        const latestCreatedAt = latest?.createdAt ?? createdAt;
        await tx.flower.update({
          where: { id: flowerId },
          data: dto.actionType === RecordActionType.Watering
            ? { lastWateredAt: latestCreatedAt }
            : { lastFertilizedAt: latestCreatedAt },
        });
      }

      return { ...created, images: image ? [image] : [] };
    });

    return { record: toRecordDto(record) };
  }

  public async remove(userId: string, recordId: string): Promise<{ deleted: true }> {
    const record = await this.prisma.careRecord.findFirst({
      where: { id: recordId, userId },
      select: { id: true },
    });
    if (!record) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    await this.prisma.careRecord.delete({ where: { id: record.id } });

    return { deleted: true };
  }

  private async assertOwnedFlower(userId: string, flowerId: string, requireNotDeleted: boolean): Promise<void> {
    const flower = await this.prisma.flower.findFirst({
      where: {
        id: flowerId,
        userId,
        ...(requireNotDeleted ? { isDeleted: false } : {}),
      },
      select: { id: true },
    });
    if (!flower) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }
  }
}
