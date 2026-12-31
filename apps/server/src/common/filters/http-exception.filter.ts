import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

interface ErrorRequestBody {
  code?: unknown;
  message?: unknown;
}

function defaultCodeForStatus(statusCode: number): string {
  switch (statusCode) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    default:
      return statusCode >= 500 ? 'UPSTREAM_FAILED' : `HTTP_${statusCode}`;
  }
}

function defaultMessageForStatus(statusCode: number): string {
  if (statusCode >= 500) {
    return '出了点问题，稍后再试';
  }

  return '请求无法处理，请检查后重试';
}

function isMulterFileSizeError(exception: unknown): boolean {
  if (typeof exception !== 'object' || exception === null) {
    return false;
  }

  const error = exception as { name?: string; code?: string };
  return error.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE';
}

/**
 * 统一错误体：{code, message, traceId}，HTTP 状态码表达类别。
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  public catch(exception: unknown, host: ArgumentsHost): void {
    const httpContext = host.switchToHttp();
    const request = httpContext.getRequest<{ method?: string; url?: string; traceId?: string }>();
    const response = httpContext.getResponse<{ status: (statusCode: number) => { json: (payload: unknown) => void } }>();
    const traceId = request.traceId ?? '';

    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = '出了点问题，稍后再试';

    if (isMulterFileSizeError(exception)) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = 'BAD_REQUEST';
      message = '图片不能超过 5MB';
    }
    else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        code = defaultCodeForStatus(statusCode);
        message = exceptionResponse;
      }
      else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const body = exceptionResponse as ErrorRequestBody;
        code = typeof body.code === 'string' ? body.code : defaultCodeForStatus(statusCode);
        if (Array.isArray(body.message)) {
          message = body.message.map(String).join('；');
        }
        else if (typeof body.message === 'string' && body.message.length > 0) {
          message = body.message;
        }
        else {
          message = defaultMessageForStatus(statusCode);
        }
      }
      else {
        code = defaultCodeForStatus(statusCode);
        message = defaultMessageForStatus(statusCode);
      }
    }

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR || !(exception instanceof HttpException)) {
      this.logger.error(
        `${request.method ?? 'UNKNOWN'} ${request.url ?? '/'} ${statusCode} traceId=${traceId} code=${code}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(statusCode).json({ code, message, traceId });
  }
}
