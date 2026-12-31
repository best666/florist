import fs from 'node:fs';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import { AppModule } from './app.module';
import { requestTraceMiddleware } from './common/middleware/request-trace.middleware';
import { UPLOAD_ROOT_DIR } from './common/utils/uploads';
import type { ServerEnvConfig } from './config/server-env';
import { resolveCorsOriginOption } from './config/server-env';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);
  const appEnv = configService.getOrThrow<ServerEnvConfig>('app');

  app.useLogger(appEnv.appLogLevels);
  app.use(requestTraceMiddleware);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: resolveCorsOriginOption(appEnv.corsOrigin) });
  app.use(compression({ threshold: 1024 }));

  fs.mkdirSync(UPLOAD_ROOT_DIR, { recursive: true });
  app.useStaticAssets(UPLOAD_ROOT_DIR, {
    prefix: '/uploads',
    maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  app.enableShutdownHooks();
  await app.listen(appEnv.port);
}

void bootstrap();
