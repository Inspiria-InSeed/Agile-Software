/**
 * FILE GUIDE
 * Verifies the Bearer access token signature, issuer, audience, time claims and identifier
 * format. Returns the verified identity; the database session is checked separately by
 * callers.
 */

import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getAuthConfig } from '../config/auth.config';

export interface VerifiedAccessIdentity {
  userId: string;
  sessionId: string;
  issuedAt: number;
  expiresAt: number;
}

@Injectable()
export class AccessTokenVerificationService {
  private readonly config = getAuthConfig();

  constructor(private readonly jwtService: JwtService) { }

  // Extract a Bearer token, verify its cryptographic signature and check required
  // access-token claims.
  async verifyAuthorization(authorization: string | undefined): Promise<VerifiedAccessIdentity> {
    if (typeof authorization !== 'string' ||
      authorization.length > 4096) {
      throw this.invalidAccessToken();
    }
    const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i
      .exec(authorization);
    if (!match ||
      match[0] !== authorization) {
      throw this.invalidAccessToken();
    }
    let claims: Record<string, unknown>;
    try {
      claims =
        await this.jwtService.verifyAsync<Record<string, unknown>>(match[1], {
          secret: this.config.jwtSecret,
          algorithms: [
            this.config.jwtAlgorithm,
          ],
          issuer: this.config.jwtIssuer,
          audience: this.config.jwtAudience,
          ignoreExpiration: false,
          clockTolerance: 0,
        });
    }
    catch {
      throw this.invalidAccessToken();
    }
    const { sub, sid, jti, tokenUse, iss, aud, iat, exp, } = claims;
    if (!this.isUuid(sub) ||
      !this.isUuid(sid) ||
      !this.isUuid(jti) ||
      tokenUse !== 'access' ||
      iss !== this.config.jwtIssuer ||
      aud !== this.config.jwtAudience ||
      typeof iat !== 'number' ||
      typeof exp !== 'number' ||
      !Number.isSafeInteger(iat) ||
      !Number.isSafeInteger(exp) ||
      iat <= 0 ||
      exp <= iat ||
      exp - iat >
      this.config.accessTokenTtlSeconds) {
      throw this.invalidAccessToken();
    }
    return {
      userId: sub,
      sessionId: sid,
      issuedAt: iat,
      expiresAt: exp,
    };
  }

  // Require the expected lowercase UUID format for authentication identifiers.
  private isUuid(value: unknown): value is string {
    return (typeof value === 'string' &&
      value.length === 36 &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
        .test(value));
  }

  // Return the same authentication failure for invalid or expired tokens.
  private invalidAccessToken(): UnauthorizedException {
    return new UnauthorizedException('Invalid or expired access token');
  }
}
