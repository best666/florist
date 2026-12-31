import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';

/**
 * 全局 60 次/分/IP 限流（进程内计数），超限返回 429 {code:"RATE_LIMITED"}。
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    _context: ExecutionContext,
    _throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw new HttpException(
      { code: 'RATE_LIMITED', message: '操作太频繁，稍后再试' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
