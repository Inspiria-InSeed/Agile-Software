
import { Injectable,UnauthorizedException } from '@nestjs/common';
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

  constructor(
    private readonly jwtService: JwtService,
  ) {}

  async issueAccessToken(
    userId: string,
    sessionId: string,
    sessionExpiresAt: Date,
    now: Date = new Date(),
  ): Promise<IssuedAccessToken> {
    this.assertUuid(userId);
    this.assertUuid(sessionId);

    const nowMs = now.getTime();
    const sessionExpiryMs =
      sessionExpiresAt.getTime();

    if (
      !Number.isFinite(nowMs) ||
      !Number.isFinite(sessionExpiryMs)
    ) {
      throw new Error(
        'Invalid token issuance timestamps',
      );
    }

    const issuedAt = Math.floor(
      nowMs / 1000,
    );

    // An access token must never outlive its session.
    const expiresAt = Math.min(
      issuedAt +
        this.config.accessTokenTtlSeconds,
      Math.floor(sessionExpiryMs / 1000),
    );

    const expiresIn =
      expiresAt - issuedAt;

    if (expiresIn <= 0) {
      throw new Error(
        'Cannot issue a token for an expired session',
      );
    }

    const accessToken =
      await this.jwtService.signAsync(
        {
          sub: userId,
          sid: sessionId,
          jti: randomUUID(),
          tokenUse: 'access',
          iat: issuedAt,
          exp: expiresAt,
        },
        {
          secret: this.config.jwtSecret,
          algorithm: this.config.jwtAlgorithm,
          issuer: this.config.jwtIssuer,
          audience: this.config.jwtAudience,
        },
      );

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
    };
  }

  generateRefreshToken(
    sessionId: string,
  ): IssuedRefreshToken {
    this.assertUuid(sessionId);

    // Generate an independent 256-bit random secret.
    const secret = randomBytes(32)
      .toString('hex');

    const refreshToken =
      `${sessionId}.${secret}`;

    return {
      refreshToken,
      refreshHash:
        this.hashRefreshToken(refreshToken),
    };
  }

  hashRefreshToken(
    refreshToken: string,
  ): string {
    return createHash('sha256')
      .update(refreshToken, 'utf8')
      .digest('hex');
  }

  getRefreshExpiresAt(
    sessionCreatedAt: Date,
    now: Date = sessionCreatedAt,
  ): Date {
    const createdAtMs =
      sessionCreatedAt.getTime();

    const nowMs = now.getTime();

    if (
      !Number.isFinite(createdAtMs) ||
      !Number.isFinite(nowMs) ||
      nowMs < createdAtMs
    ) {
      throw new Error(
        'Invalid session timestamps',
      );
    }

    const maximumExpiryMs =
      createdAtMs +
      this.config.sessionMaxTtlSeconds * 1000;

    if (nowMs >= maximumExpiryMs) {
      throw new Error(
        'Maximum session lifetime exceeded',
      );
    }

    const idleExpiryMs =
      nowMs +
      this.config.refreshIdleTtlSeconds * 1000;

    return new Date(
      Math.min(
        idleExpiryMs,
        maximumExpiryMs,
      ),
    );
  }

  private assertUuid(
    value: string,
  ): void {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

    if (
      typeof value !== 'string' ||
      value.length !== 36 ||
      !uuidPattern.test(value)
    ) {
      throw new Error(
        'Invalid authentication identifier',
      );
    }
  }async verifyAccessToken(token: string): Promise<AccessTokenClaims> {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedException('Missing access token');
    }

    try {
      const claims = await this.jwtService.verifyAsync<AccessTokenClaims>(token);

      if (
        !claims ||
        claims.tokenUse !== 'access' ||
        typeof claims.sub !== 'string' ||
        typeof claims.sid !== 'string'
      ) {
        throw new UnauthorizedException('Invalid access token claims');
      }

      this.assertUuid(claims.sub);
      this.assertUuid(claims.sid);

      return claims;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}  