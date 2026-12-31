import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ServerEnvConfig } from '../../config/server-env';

export const SESSION_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface SessionTokenPayload {
  uid: string;
  iat: number;
  exp: number;
}

/**
 * 会话 token：base64url({"uid","iat","exp"}) + "." + base64url(hmac_sha256(前段, SESSION_SECRET))。
 */
@Injectable()
export class TokenService {
  private readonly secret: string;

  public constructor(configService: ConfigService) {
    this.secret = configService.getOrThrow<ServerEnvConfig>('app').sessionSecret;
  }

  public sign(uid: string): string {
    const iat = Math.floor(Date.now() / 1000);
    const payload: SessionTokenPayload = {
      uid,
      iat,
      exp: iat + SESSION_TOKEN_TTL_SECONDS,
    };
    const payloadPart = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');

    return `${payloadPart}.${this.signPart(payloadPart)}`;
  }

  public verify(token: string): SessionTokenPayload | null {
    const parts = token.split('.');
    if (parts.length !== 2) {
      return null;
    }

    const payloadPart = parts[0] ?? '';
    const signaturePart = parts[1] ?? '';
    if (payloadPart.length === 0 || signaturePart.length === 0) {
      return null;
    }

    const expectedSignature = Buffer.from(this.signPart(payloadPart), 'utf8');
    const actualSignature = Buffer.from(signaturePart, 'utf8');
    if (expectedSignature.length !== actualSignature.length || !timingSafeEqual(expectedSignature, actualSignature)) {
      return null;
    }

    try {
      const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as Partial<SessionTokenPayload>;
      if (
        typeof payload.uid !== 'string'
        || payload.uid.length === 0
        || typeof payload.iat !== 'number'
        || typeof payload.exp !== 'number'
      ) {
        return null;
      }

      if (payload.exp <= Math.floor(Date.now() / 1000)) {
        return null;
      }

      return { uid: payload.uid, iat: payload.iat, exp: payload.exp };
    }
    catch {
      return null;
    }
  }

  private signPart(payloadPart: string): string {
    return createHmac('sha256', this.secret).update(payloadPart).digest('base64url');
  }
}
