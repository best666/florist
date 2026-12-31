import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthSession } from '@florist/contracts';
import type { User } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { sha256Hex } from '../../common/utils/date-key';
import { createEntityId } from '../../common/utils/entity-id';
import { isUniqueConstraintError } from '../../common/utils/prisma-error';
import { TokenService } from '../../common/services/token.service';
import type { ServerEnvConfig } from '../../config/server-env';
import { PrismaService } from '../prisma/prisma.service';
import { toUserDto } from '../users/user.presenter';
import { WechatService } from './wechat.service';

const H5_SCAN_TTL_MS = 120_000;
const H5_SCAN_EXPIRES_IN_SECONDS = 120;

interface H5ScanEntry {
  status: 'pending' | 'confirmed';
  expiresAt: number;
  session?: AuthSession;
}

export interface H5ScanStartResult {
  scene: string;
  qrBase64: string;
  expiresIn: number;
}

export type H5ScanStatus =
  | { status: 'pending' }
  | { status: 'expired' }
  | ({ status: 'confirmed' } & AuthSession);

@Injectable()
export class AuthService {
  private readonly appEnv: ServerEnvConfig;
  /** 扫码登录 scene 状态：单实例进程内 Map，TTL 120 秒，一次性。 */
  private readonly h5Scans = new Map<string, H5ScanEntry>();

  public constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
    private readonly wechatService: WechatService,
  ) {
    this.appEnv = configService.getOrThrow<ServerEnvConfig>('app');
  }

  /** 小程序微信登录：uni.login code → openid → 用户。 */
  public async loginWechat(code: string): Promise<AuthSession> {
    const { openid } = await this.wechatService.code2Session(code);
    return this.loginByOpenId(openid);
  }

  /** H5 扫码登录第一步：取 scene + 小程序码。 */
  public async startH5ScanLogin(): Promise<H5ScanStartResult> {
    this.pruneExpiredScans();
    const scene = randomBytes(16).toString('hex');
    const qrCode = await this.wechatService.getUnlimitedQrCode(scene);
    this.h5Scans.set(scene, { status: 'pending', expiresAt: Date.now() + H5_SCAN_TTL_MS });

    return {
      scene,
      qrBase64: `data:image/png;base64,${qrCode.toString('base64')}`,
      expiresIn: H5_SCAN_EXPIRES_IN_SECONDS,
    };
  }

  /** H5 轮询：confirmed 只返回一次，返回后立即删除该 scene。 */
  public getH5ScanStatus(scene: string): H5ScanStatus {
    const entry = this.h5Scans.get(scene);
    if (!entry || entry.expiresAt <= Date.now()) {
      this.h5Scans.delete(scene);
      return { status: 'expired' };
    }

    if (entry.status === 'pending' || !entry.session) {
      return { status: 'pending' };
    }

    this.h5Scans.delete(scene);
    return { status: 'confirmed', token: entry.session.token, user: entry.session.user };
  }

  /** 小程序确认页：用本次 uni.login 的 code 换 openid，把会话绑到 scene。 */
  public async confirmWechatScan(scene: string, code: string): Promise<{ confirmed: true }> {
    const entry = this.h5Scans.get(scene);
    if (!entry) {
      throw this.scanNotFound();
    }

    if (entry.expiresAt <= Date.now()) {
      this.h5Scans.delete(scene);
      throw this.scanNotFound();
    }

    if (entry.status !== 'pending') {
      throw this.scanNotFound();
    }

    const { openid } = await this.wechatService.code2Session(code);

    // code 换 openid 期间 scene 可能已过期或被并发确认，再检查一次
    const freshEntry = this.h5Scans.get(scene);
    if (!freshEntry || freshEntry.expiresAt <= Date.now() || freshEntry.status !== 'pending') {
      throw this.scanNotFound();
    }

    const session = await this.loginByOpenId(openid);
    freshEntry.status = 'confirmed';
    freshEntry.session = session;

    return { confirmed: true };
  }

  private async loginByOpenId(openid: string): Promise<AuthSession> {
    const wechatOpenIdHash = sha256Hex(`${openid}${this.appEnv.sessionSecret}`);
    const existingUser = await this.prisma.user.findUnique({ where: { wechatOpenIdHash } });
    const user = existingUser
      ? await this.prisma.user.update({
        where: { id: existingUser.id },
        data: { lastLoginAt: new Date() },
      })
      : await this.createUser(wechatOpenIdHash);

    return { token: this.tokenService.sign(user.id), user: toUserDto(user) };
  }

  private async createUser(wechatOpenIdHash: string): Promise<User> {
    try {
      return await this.prisma.user.create({
        data: {
          id: createEntityId('usr'),
          nickname: '',
          wechatOpenIdHash,
          status: 'normal',
          lastLoginAt: new Date(),
        },
      });
    }
    catch (error) {
      // 并发首次登录：唯一键冲突时读取已创建的用户
      if (isUniqueConstraintError(error)) {
        const existing = await this.prisma.user.findUnique({ where: { wechatOpenIdHash } });
        if (existing) {
          return existing;
        }
      }

      throw error;
    }
  }

  private pruneExpiredScans(): void {
    const now = Date.now();
    for (const [scene, entry] of this.h5Scans) {
      if (entry.expiresAt <= now) {
        this.h5Scans.delete(scene);
      }
    }
  }

  private scanNotFound(): NotFoundException {
    return new NotFoundException({ code: 'NOT_FOUND', message: '没找到相关内容。' });
  }
}
