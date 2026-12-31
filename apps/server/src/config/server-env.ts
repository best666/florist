import path from 'node:path';
import process from 'node:process';
import type { LogLevel } from '@nestjs/common';

export type ServerRuntimeMode = 'development' | 'production' | 'test';

export type MiniProgramEnvVersion = 'release' | 'trial' | 'develop';

export interface ServerEnvSource {
  readonly PORT?: string;
  readonly DATABASE_URL?: string;
  readonly CORS_ORIGIN?: string;
  readonly SESSION_SECRET?: string;
  readonly WECHAT_MINI_PROGRAM_APP_ID?: string;
  readonly WECHAT_MINI_PROGRAM_APP_SECRET?: string;
  readonly WECHAT_MINIPROGRAM_ENV_VERSION?: string;
  readonly AI_AGENT_URL?: string;
  readonly AI_AGENT_API_KEY?: string;
}

export interface ServerEnvConfig {
  readonly port: number;
  readonly databaseUrl: string;
  readonly corsOrigin: string;
  readonly sessionSecret: string;
  readonly wechatMiniProgramAppId: string;
  readonly wechatMiniProgramAppSecret: string;
  readonly wechatMiniprogramEnvVersion: MiniProgramEnvVersion;
  readonly aiAgentUrl: string;
  readonly aiAgentApiKey: string;
  readonly appLogLevels: LogLevel[];
}

export const SERVER_ENV_DEFAULTS = {
  port: 3000,
  databaseUrl: 'mysql://user:password@127.0.0.1:3307/florist?connection_limit=5',
  corsOrigin: 'http://localhost:9000',
  sessionSecret: 'dev-only-session-secret-change-me-32ch',
  wechatMiniprogramEnvVersion: 'release',
  aiAgentUrl: 'http://127.0.0.1:8000',
  aiAgentApiKey: 'florist-agent-api-key-change-me',
} as const;

const MINIPROGRAM_ENV_VERSIONS: MiniProgramEnvVersion[] = ['release', 'trial', 'develop'];

function normalizeServerMode(nodeEnv?: string): ServerRuntimeMode {
  if (nodeEnv === 'production') {
    return 'production';
  }

  if (nodeEnv === 'test') {
    return 'test';
  }

  return 'development';
}

function normalizeString(value: string | undefined, fallback: string): string {
  const normalizedValue = value?.trim();
  return normalizedValue && normalizedValue.length > 0 ? normalizedValue : fallback;
}

function normalizeNumber(value: string | undefined, fallback: number): number {
  const parsedValue = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsedValue) ? parsedValue : fallback;
}

function normalizeMiniProgramEnvVersion(value: string | undefined): MiniProgramEnvVersion {
  const normalized = value?.trim().toLowerCase();
  return MINIPROGRAM_ENV_VERSIONS.includes(normalized as MiniProgramEnvVersion)
    ? normalized as MiniProgramEnvVersion
    : SERVER_ENV_DEFAULTS.wechatMiniprogramEnvVersion;
}

function defaultLogLevels(): LogLevel[] {
  return normalizeServerMode(process.env.NODE_ENV) === 'production'
    ? ['warn', 'error']
    : ['log', 'warn', 'error', 'debug', 'verbose'];
}

/**
 * 方案 4.8：server 只读 apps/server/.env。
 */
export function getServerEnvFilePaths(): string[] {
  return [path.resolve(process.cwd(), '.env')];
}

export function resolveServerEnv(envSource: ServerEnvSource): ServerEnvConfig {
  const config: ServerEnvConfig = {
    port: normalizeNumber(envSource.PORT, SERVER_ENV_DEFAULTS.port),
    databaseUrl: normalizeString(envSource.DATABASE_URL, SERVER_ENV_DEFAULTS.databaseUrl),
    corsOrigin: normalizeString(envSource.CORS_ORIGIN, SERVER_ENV_DEFAULTS.corsOrigin),
    sessionSecret: normalizeString(envSource.SESSION_SECRET, SERVER_ENV_DEFAULTS.sessionSecret),
    wechatMiniProgramAppId: normalizeString(envSource.WECHAT_MINI_PROGRAM_APP_ID, ''),
    wechatMiniProgramAppSecret: normalizeString(envSource.WECHAT_MINI_PROGRAM_APP_SECRET, ''),
    wechatMiniprogramEnvVersion: normalizeMiniProgramEnvVersion(envSource.WECHAT_MINIPROGRAM_ENV_VERSION),
    aiAgentUrl: normalizeString(envSource.AI_AGENT_URL, SERVER_ENV_DEFAULTS.aiAgentUrl).replace(/\/$/, ''),
    aiAgentApiKey: normalizeString(envSource.AI_AGENT_API_KEY, SERVER_ENV_DEFAULTS.aiAgentApiKey),
    appLogLevels: defaultLogLevels(),
  };

  if (normalizeServerMode(process.env.NODE_ENV) === 'production' && config.sessionSecret === SERVER_ENV_DEFAULTS.sessionSecret) {
    console.warn('[Florist] SESSION_SECRET 使用了默认值，生产环境必须覆盖为 ≥32 位随机串。');
  }

  return config;
}

export function validateServerEnv(
  envSource: Record<string, unknown>,
): Record<string, unknown> {
  const parsedEnv = resolveServerEnv(envSource as ServerEnvSource);

  return {
    ...envSource,
    PORT: String(parsedEnv.port),
    DATABASE_URL: parsedEnv.databaseUrl,
    CORS_ORIGIN: parsedEnv.corsOrigin,
    SESSION_SECRET: parsedEnv.sessionSecret,
    WECHAT_MINI_PROGRAM_APP_ID: parsedEnv.wechatMiniProgramAppId,
    WECHAT_MINI_PROGRAM_APP_SECRET: parsedEnv.wechatMiniProgramAppSecret,
    WECHAT_MINIPROGRAM_ENV_VERSION: parsedEnv.wechatMiniprogramEnvVersion,
    AI_AGENT_URL: parsedEnv.aiAgentUrl,
    AI_AGENT_API_KEY: parsedEnv.aiAgentApiKey,
  };
}

export function resolveCorsOriginOption(corsOrigin: string): true | string[] {
  if (corsOrigin.trim() === '*') {
    return true;
  }

  const originList = corsOrigin
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => origin.length > 0);

  return originList.length > 0
    ? originList
    : [SERVER_ENV_DEFAULTS.corsOrigin];
}
