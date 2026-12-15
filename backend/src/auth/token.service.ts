/**
 * FILE GUIDE
 * Creates signed JWT access tokens and random refresh credentials. Computes SHA-256 refresh
 * hashes and limits expiry to the configured idle and absolute session lifetimes.
 */

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { getAuthConfig } from '../config/auth.config';

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  jti: string;
  tokenUse: 'access';
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export interface IssuedAccessToken {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface IssuedRefreshToken {
  refreshToken: string;
  refreshHash: string;
}

@Injectable()
export class TokenService {
  private readonly config = getAuthConfig();

  constructor(private readonly jwtService: JwtService) { }

  // Validate session identifiers and time bounds, then sign the JWT. Its expiry is capped
  // by the session expiry.
  async issueAccessToken(
    userId: string,
    sessionId: string,
    sessionExpiresAt: Date,
    now: Date = new Date()
  ): Promise<IssuedAccessToken> {
    this.assertUuid(userId);
    this.assertUuid(sessionId);
    const nowMs = now.getTime();
    const sessionExpiryMs = sessionExpiresAt.getTime();
    if (!Number.isFinite(nowMs) ||
      !Number.isFinite(sessionExpiryMs)) {
      throw new Error('Invalid token issuance timestamps');
    }
    const issuedAt = Math.floor(nowMs / 1000);
    // An access token must never outlive its session.
    const expiresAt = Math.min(issuedAt +
      this.config.accessTokenTtlSeconds, Math.floor(sessionExpiryMs / 1000));
    const expiresIn = expiresAt - issuedAt;
    if (expiresIn <= 0) {
      throw new Error('Cannot issue a token for an expired session');
    }
    const accessToken = await this.jwtService.signAsync({
      sub: userId,
      sid: sessionId,
      jti: randomUUID(),
      tokenUse: 'access',
      iat: issuedAt,
      exp: expiresAt,
    }, {
      secret: this.config.jwtSecret,
      algorithm: this.config.jwtAlgorithm,
      issuer: this.config.jwtIssuer,
      audience: this.config.jwtAudience,
    });
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
    };
  }

  // Generate a random secret and combine it with the session UUID; return the plaintext
  // credential and its hash.
  generateRefreshToken(sessionId: string): IssuedRefreshToken {
    this.assertUuid(sessionId);
    // Generate an independent 256-bit random secret.
    const secret = randomBytes(32)
      .toString('hex');
    const refreshToken = `${sessionId}.${secret}`;
    return {
      refreshToken,
      refreshHash: this.hashRefreshToken(refreshToken),
    };
  }

  // Produce the SHA-256 digest stored in the session row.
  hashRefreshToken(refreshToken: string): string {
    return createHash('sha256')
      .update(refreshToken, 'utf8')
      .digest('hex');
  }

  // Calculate the sliding idle expiry, bounded by the absolute session lifetime.
  getRefreshExpiresAt(sessionCreatedAt: Date, now: Date = sessionCreatedAt): Date {
    const createdAtMs = sessionCreatedAt.getTime();
    const nowMs = now.getTime();
    if (!Number.isFinite(createdAtMs) ||
      !Number.isFinite(nowMs) ||
      nowMs < createdAtMs) {
      throw new Error('Invalid session timestamps');
    }
    const maximumExpiryMs = createdAtMs +
      this.config.sessionMaxTtlSeconds * 1000;
    if (nowMs >= maximumExpiryMs) {
      throw new Error('Maximum session lifetime exceeded');
    }
    const idleExpiryMs = nowMs +
      this.config.refreshIdleTtlSeconds * 1000;
    return new Date(Math.min(idleExpiryMs, maximumExpiryMs));
  }

  // Reject invalid user or session identifiers before issuing tokens.
  private assertUuid(value: string): void {
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (typeof value !== 'string' ||
      value.length !== 36 ||
      !uuidPattern.test(value)) {
      throw new Error('Invalid authentication identifier');
    }
  }
}
