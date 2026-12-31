import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ServerEnvConfig } from '../../config/server-env';

interface Jscode2SessionResponse {
  openid?: string;
  errcode?: number;
  errmsg?: string;
}

interface AccessTokenResponse {
  access_token?: string;
  expires_in?: number;
  errcode?: number;
  errmsg?: string;
}

const ACCESS_TOKEN_EXPIRY_SAFETY_MS = 5 * 60 * 1000;
const WECHAT_REQUEST_TIMEOUT_MS = 10_000;

@Injectable()
export class WechatService {
  private readonly logger = new Logger(WechatService.name);
  private readonly appEnv: ServerEnvConfig;
  private accessTokenCache: { token: string; expiresAt: number } | null = null;

  public constructor(configService: ConfigService) {
    this.appEnv = configService.getOrThrow<ServerEnvConfig>('app');
  }

  /** 小程序 jscode2session。 */
  public async code2Session(code: string): Promise<{ openid: string }> {
    const appId = this.appEnv.wechatMiniProgramAppId;
    const appSecret = this.appEnv.wechatMiniProgramAppSecret;
    if (!appId || !appSecret) {
      this.logger.warn('WECHAT_MINI_PROGRAM_APP_ID/SECRET 未配置，无法微信登录');
      throw this.wechatLoginFailed();
    }

    try {
      const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(appId)}&secret=${encodeURIComponent(appSecret)}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
      const data = await this.fetchJson<Jscode2SessionResponse>(url);
      if (!data.openid) {
        this.logger.warn(`code2Session 失败 errcode=${data.errcode ?? 'unknown'}`);
        throw this.wechatLoginFailed();
      }

      return { openid: data.openid };
    }
    catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      this.logger.warn(`code2Session 请求失败: ${error instanceof Error ? error.message : String(error)}`);
      throw this.wechatLoginFailed();
    }
  }

  /** 稳定版 access_token，进程内缓存至过期前 5 分钟。 */
  private async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.accessTokenCache && this.accessTokenCache.expiresAt > now) {
      return this.accessTokenCache.token;
    }

    const appId = this.appEnv.wechatMiniProgramAppId;
    const appSecret = this.appEnv.wechatMiniProgramAppSecret;
    if (!appId || !appSecret) {
      throw new Error('WECHAT_MINI_PROGRAM_APP_ID/SECRET 未配置');
    }

    const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(appId)}&secret=${encodeURIComponent(appSecret)}`;
    const data = await this.fetchJson<AccessTokenResponse>(url);
    if (!data.access_token || typeof data.expires_in !== 'number') {
      throw new Error(`cgi-bin/token 失败 errcode=${data.errcode ?? 'unknown'}`);
    }

    const ttlMs = Math.max(data.expires_in * 1000 - ACCESS_TOKEN_EXPIRY_SAFETY_MS, 60_000);
    this.accessTokenCache = { token: data.access_token, expiresAt: now + ttlMs };

    return data.access_token;
  }

  /** 生成小程序无限制码（PNG Buffer）。 */
  public async getUnlimitedQrCode(scene: string): Promise<Buffer> {
    try {
      const accessToken = await this.getAccessToken();
      const url = `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${encodeURIComponent(accessToken)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          scene,
          page: 'pages/auth/scan',
          width: 280,
          env_version: this.appEnv.wechatMiniprogramEnvVersion,
          // 小程序还没发布正式版时，微信按已发布版本校验页面会报 41030；页面路径固定，跳过校验
          check_path: false,
        }),
        signal: AbortSignal.timeout(WECHAT_REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') ?? '';
      const buffer = Buffer.from(await response.arrayBuffer());
      if (contentType.includes('application/json')) {
        // 微信在出错时返回 JSON 而不是图片
        let message = 'getwxacodeunlimit 返回 JSON 错误';
        try {
          const data = JSON.parse(buffer.toString('utf8')) as { errcode?: number; errmsg?: string };
          message = `errcode=${data.errcode ?? 'unknown'} ${data.errmsg ?? ''}`;
        }
        catch {
          // 保留默认错误信息
        }
        throw new Error(message);
      }

      if (buffer.length === 0) {
        throw new Error('小程序码响应为空');
      }

      return buffer;
    }
    catch (error) {
      this.logger.warn(`小程序码生成失败: ${error instanceof Error ? error.message : String(error)}`);
      throw this.qrGenerateFailed();
    }
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url, { signal: AbortSignal.timeout(WECHAT_REQUEST_TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json() as T;
  }

  private wechatLoginFailed(): HttpException {
    return new HttpException(
      { code: 'WECHAT_LOGIN_FAILED', message: '微信登录暂不可用，请稍后再试' },
      HttpStatus.BAD_GATEWAY,
    );
  }

  private qrGenerateFailed(): HttpException {
    return new HttpException(
      { code: 'QR_GENERATE_FAILED', message: '二维码生成失败，稍后再试' },
      HttpStatus.BAD_GATEWAY,
    );
  }
}
