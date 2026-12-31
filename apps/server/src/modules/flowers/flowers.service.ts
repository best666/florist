import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  FlowerCareDifficulty,
  FlowerCategory,
  FlowerPlacement,
  PlantStatus,
  type IFlower,
} from '@florist/contracts';
import type { Flower } from '@prisma/client';
import { createEntityId } from '../../common/utils/entity-id';
import { isUserUploadUrl } from '../../common/utils/uploads';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFlowerDto, UpdateFlowerDto } from './dto/flower.dto';

interface FlowerImageRef {
  id: string;
  url: string;
}

type FlowerWithImages = Flower & { images: FlowerImageRef[] };

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

function resolveCoverUrl(flower: FlowerWithImages): string | null {
  if (!flower.coverImageId) {
    return null;
  }

  return flower.images.find(image => image.id === flower.coverImageId)?.url ?? null;
}

function toFlowerDto(flower: FlowerWithImages): IFlower {
  return {
    id: flower.id,
    userId: flower.userId,
    name: flower.name,
    nickname: flower.nickname,
    category: flower.category as FlowerCategory | null,
    placement: flower.placement as FlowerPlacement | null,
    careDifficulty: flower.careDifficulty as FlowerCareDifficulty | null,
    careStatus: flower.careStatus as PlantStatus,
    coverImageId: flower.coverImageId,
    coverUrl: resolveCoverUrl(flower),
    purchasedAt: flower.purchasedAt ? flower.purchasedAt.toISOString() : null,
    note: flower.note,
    lastWateredAt: flower.lastWateredAt ? flower.lastWateredAt.toISOString() : null,
    lastFertilizedAt: flower.lastFertilizedAt ? flower.lastFertilizedAt.toISOString() : null,
    createdAt: flower.createdAt.toISOString(),
    updatedAt: flower.updatedAt.toISOString(),
    isDeleted: flower.isDeleted,
    deletedAt: flower.deletedAt ? flower.deletedAt.toISOString() : null,
  };
}

const COVER_IMAGE_SELECT = { select: { id: true, url: true } } as const;

interface FlowerUpdateData {
  nickname?: string;
  name?: string | null;
  category?: string | null;
  placement?: string | null;
  careDifficulty?: string | null;
  careStatus?: string;
  purchasedAt?: Date;
  note?: string | null;
  coverImageId?: string | null;
}

@Injectable()
export class FlowersService {
  public constructor(private readonly prisma: PrismaService) {}

  public async list(userId: string): Promise<{ items: IFlower[] }> {
    const flowers = await this.prisma.flower.findMany({
      where: { userId, isDeleted: false },
      orderBy: { updatedAt: 'desc' },
      include: { images: COVER_IMAGE_SELECT },
    });

    return { items: flowers.map(toFlowerDto) };
  }

  public async create(userId: string, dto: CreateFlowerDto): Promise<{ flower: IFlower }> {
    const coverUrl = emptyToNull(dto.coverUrl);
    if (coverUrl !== null) {
      this.assertOwnedUpload(userId, coverUrl);
    }

    const flower = await this.prisma.$transaction(async (tx) => {
      const created = await tx.flower.create({
        data: {
          id: createEntityId('flw'),
          userId,
          nickname: dto.nickname,
          name: emptyToNull(dto.name),
          category: dto.category ?? null,
          placement: dto.placement ?? null,
          careDifficulty: dto.careDifficulty ?? null,
          careStatus: PlantStatus.Normal,
          purchasedAt: dto.purchasedAt ? new Date(dto.purchasedAt) : null,
          note: emptyToNull(dto.note),
        },
      });
      if (coverUrl === null) {
        return { ...created, images: [] as FlowerImageRef[] };
      }

      const image = await tx.flowerImage.create({
        data: { id: createEntityId('fim'), flowerId: created.id, url: coverUrl },
      });
      const updated = await tx.flower.update({
        where: { id: created.id },
        data: { coverImageId: image.id },
      });

      return { ...updated, images: [{ id: image.id, url: image.url }] };
    });

    return { flower: toFlowerDto(flower) };
  }

  public async getOne(userId: string, flowerId: string): Promise<{ flower: IFlower }> {
    const flower = await this.findOwned(userId, flowerId);

    return { flower: toFlowerDto(flower) };
  }

  public async update(userId: string, flowerId: string, dto: UpdateFlowerDto): Promise<{ flower: IFlower }> {
    const existing = await this.findOwned(userId, flowerId);
    const data: FlowerUpdateData = {};

    if (dto.nickname !== undefined) {
      data.nickname = dto.nickname;
    }
    if (dto.name !== undefined) {
      data.name = emptyToNull(dto.name ?? undefined);
    }
    if (dto.category !== undefined) {
      data.category = dto.category;
    }
    if (dto.placement !== undefined) {
      data.placement = dto.placement;
    }
    if (dto.careDifficulty !== undefined) {
      data.careDifficulty = dto.careDifficulty;
    }
    if (dto.careStatus !== undefined) {
      data.careStatus = dto.careStatus;
    }
    if (dto.purchasedAt !== undefined) {
      if (dto.purchasedAt === null) {
        throw new BadRequestException({ code: 'BAD_REQUEST', message: '入手日期格式不正确' });
      }

      data.purchasedAt = new Date(dto.purchasedAt);
    }
    if (dto.note !== undefined) {
      data.note = emptyToNull(dto.note ?? undefined);
    }

    let createdCoverImage: FlowerImageRef | null = null;
    if (dto.coverUrl !== undefined) {
      const nextCoverUrl = emptyToNull(dto.coverUrl ?? undefined);
      if (nextCoverUrl === null) {
        data.coverImageId = null;
      }
      else {
        this.assertOwnedUpload(userId, nextCoverUrl);
        if (nextCoverUrl !== resolveCoverUrl(existing)) {
          createdCoverImage = { id: createEntityId('fim'), url: nextCoverUrl };
          data.coverImageId = createdCoverImage.id;
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (createdCoverImage !== null) {
        await tx.flowerImage.create({
          data: { id: createdCoverImage.id, flowerId: existing.id, url: createdCoverImage.url },
        });
      }

      return tx.flower.update({
        where: { id: existing.id },
        data,
        include: { images: COVER_IMAGE_SELECT },
      });
    });

    return { flower: toFlowerDto(updated) };
  }

  /** 软删除：记录与图片保留，列表与每日建议不再包含。 */
  public async remove(userId: string, flowerId: string): Promise<{ deleted: true }> {
    await this.findOwned(userId, flowerId);
    await this.prisma.flower.update({
      where: { id: flowerId },
      data: { isDeleted: true, deletedAt: new Date() },
    });

    return { deleted: true };
  }

  private async findOwned(userId: string, flowerId: string): Promise<FlowerWithImages> {
    const flower = await this.prisma.flower.findFirst({
      where: { id: flowerId, userId },
      include: { images: COVER_IMAGE_SELECT },
    });
    if (!flower) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    return flower;
  }

  private assertOwnedUpload(userId: string, url: string): void {
    if (!isUserUploadUrl(userId, url)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }
  }
}
