import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IdentifyPlantResult, WeatherSnapshot } from '@florist/contracts';
import type { ServerEnvConfig } from '../../config/server-env';

export interface AgentAdvicePlant {
  flowerId: string;
  name: string | null;
  nickname: string;
  category: string | null;
  placement: string | null;
  careDifficulty: string | null;
  careStatus: string;
  note: string | null;
  purchasedAt: string | null;
  lastWateredAt: string | null;
  lastFertilizedAt: string | null;
  records: Array<{ actionType: string; note: string | null; createdAt: string }>;
}

export interface AgentAdviceRequest {
  date: string;
  season: string;
  weather: WeatherSnapshot | null;
  plants: AgentAdvicePlant[];
}

export interface AgentAdviceResponse {
  items: unknown;
}

const AGENT_TIMEOUT_MS = 70_000;

@Injectable()
export class AiAgentClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  public constructor(configService: ConfigService) {
    const appEnv = configService.getOrThrow<ServerEnvConfig>('app');
    this.baseUrl = appEnv.aiAgentUrl;
    this.apiKey = appEnv.aiAgentApiKey;
  }

  public identify(imageBase64: string, mimeType: string): Promise<IdentifyPlantResult> {
    return this.post<IdentifyPlantResult>('/identify', { imageBase64, mimeType });
  }

  public dailyAdvice(payload: AgentAdviceRequest): Promise<AgentAdviceResponse> {
    return this.post<AgentAdviceResponse>('/advice/daily', payload);
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(AGENT_TIMEOUT_MS),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`agent ${path} status=${response.status} ${text.slice(0, 200)}`);
    }

    return await response.json() as T;
  }
}
