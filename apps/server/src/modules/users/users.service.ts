import { Injectable, NotFoundException } from '@nestjs/common';
import type { IUser } from '@florist/contracts';
import type { User } from '@prisma/client';
import { isRecordNotFoundError } from '../../common/utils/prisma-error';
import { PrismaService } from '../prisma/prisma.service';
import { WeatherService } from '../weather/weather.service';
import { toUserDto } from './user.presenter';
import { UpdateUserDto } from './dto/update-user.dto';

interface UserUpdateData {
  nickname?: string;
  avatarUrl?: string;
  cityName?: string | null;
  cityLat?: number | null;
  cityLng?: number | null;
}

@Injectable()
export class UsersService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly weatherService: WeatherService,
  ) {}

  public async getMe(userId: string): Promise<{ user: IUser }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
    }

    return { user: toUserDto(user) };
  }

  public async updateMe(userId: string, dto: UpdateUserDto): Promise<{ user: IUser }> {
    const data: UserUpdateData = {};
    if (dto.nickname !== undefined) {
      data.nickname = dto.nickname;
    }
    if (dto.avatarUrl !== undefined) {
      data.avatarUrl = dto.avatarUrl;
    }
    if (dto.cityName !== undefined) {
      if (dto.cityName.length === 0) {
        data.cityName = null;
        data.cityLat = null;
        data.cityLng = null;
      }
      else {
        // 解析不到抛 400 CITY_NOT_FOUND，上游失败抛 502 GEOCODE_FAILED
        const resolved = await this.weatherService.geocodeCity(dto.cityName);
        data.cityName = resolved.name;
        data.cityLat = resolved.latitude;
        data.cityLng = resolved.longitude;
      }
    }

    const user = await this.updateUserOrNotFound(userId, data);

    return { user: toUserDto(user) };
  }

  private async updateUserOrNotFound(userId: string, data: UserUpdateData): Promise<User> {
    try {
      return await this.prisma.user.update({ where: { id: userId }, data });
    }
    catch (error) {
      if (isRecordNotFoundError(error)) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
      }

      throw error;
    }
  }
}
