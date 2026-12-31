import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

/** 从 Bearer token 解析出的当前用户 id（AuthGuard 写入请求）。 */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<{ userId?: string }>();
    if (!request.userId) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: '登录已过期，请重新登录' });
    }

    return request.userId;
  },
);
