import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

interface TracedRequest {
  method?: string;
  url?: string;
  originalUrl?: string;
  traceId?: string;
}

interface TracedResponse {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  on: (event: 'finish', listener: () => void) => void;
}

const logger = new Logger('HTTP');

/**
 * 用 express middleware 在最前面生成 traceId（早于守卫），并记录请求日志。
 * 不记录请求体，避免泄露邮箱、token。
 */
export function requestTraceMiddleware(
  request: TracedRequest,
  response: TracedResponse,
  next: () => void,
): void {
  const traceId = randomUUID();
  request.traceId = traceId;
  response.setHeader('x-trace-id', traceId);
  const startedAt = Date.now();

  response.on('finish', () => {
    logger.log(
      `${request.method ?? 'UNKNOWN'} ${request.originalUrl ?? request.url ?? '/'} ${response.statusCode ?? 0} ${Date.now() - startedAt}ms traceId=${traceId}`,
    );
  });

  next();
}
