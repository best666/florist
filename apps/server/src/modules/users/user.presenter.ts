import type { IUser, UserStatus } from '@florist/contracts';
import type { User } from '@prisma/client';

function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

/**
 * User 行 → 对外 user JSON（不含 wechatOpenIdHash / cityLat / cityLng）。
 */
export function toUserDto(user: User): IUser {
  return {
    id: user.id,
    nickname: user.nickname,
    avatarUrl: user.avatarUrl,
    cityName: user.cityName,
    status: user.status as UserStatus,
    lastLoginAt: toIso(user.lastLoginAt),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
