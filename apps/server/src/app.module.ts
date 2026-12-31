import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { CommonInfraModule } from './common/modules/common-infra.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AuthGuard } from './common/guards/auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { appConfig } from './config/app.config';
import { getServerEnvFilePaths, validateServerEnv } from './config/server-env';
import { AiModule } from './modules/ai/ai.module';
import { AuthModule } from './modules/auth/auth.module';
import { FlowersModule } from './modules/flowers/flowers.module';
import { HealthModule } from './modules/health/health.module';
import { ImageModule } from './modules/image/image.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { RecordsModule } from './modules/records/records.module';
import { UsersModule } from './modules/users/users.module';
import { WeatherModule } from './modules/weather/weather.module';

const GLOBAL_RATE_LIMIT_PER_MINUTE = 60;
const ONE_MINUTE_MS = 60_000;

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: getServerEnvFilePaths(),
      load: [appConfig],
      validate: validateServerEnv,
      expandVariables: true,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: () => [{ ttl: ONE_MINUTE_MS, limit: GLOBAL_RATE_LIMIT_PER_MINUTE }],
    }),
    CommonInfraModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    UsersModule,
    FlowersModule,
    RecordsModule,
    ImageModule,
    WeatherModule,
    AiModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
