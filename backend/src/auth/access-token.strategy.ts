/**
 * FILE GUIDE
 * Passport strategy named login-access. It checks the token and looks up the associated
 * session and active user in PostgreSQL. A valid JWT alone is not sufficient if the
 * database session is revoked.
 */

import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import {
  ExtractJwt,
  Strategy,
} from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import {
  getAuthConfig,
  SESSION_MAX_TTL_SECONDS,
} from '../config/auth.config';
import { AccessTokenVerificationService, } from './access-token-verification.service';
import type { VerifiedAccessIdentity, } from './access-token-verification.service';

@Injectable()
export class AccessTokenStrategy extends PassportStrategy(Strategy, 'login-access') {

  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: AccessTokenVerificationService
  ) {
    const config = getAuthConfig();
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.jwtSecret,
      algorithms: [config.jwtAlgorithm],
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
      ignoreExpiration: false,
      passReqToCallback: true,
    });
  }

  // After Passport authentication, verify the database session and account are still
  // valid, then return the identity used by route guards.
  async validate(request: Request): Promise<VerifiedAccessIdentity> {
    const identity = await this.verification.verifyAuthorization(request.headers.authorization);
    const sessions = await this.prisma.$queryRaw<{
      id: string;
    }[]> `
      WITH verification_clock AS (
        SELECT statement_timestamp() AS "now"
      )
      SELECT s."id"
      FROM "public"."auth_sessions" s
      JOIN "public"."users" u
        ON u."id" = s."user_id"
      CROSS JOIN verification_clock c
      WHERE s."id" = ${identity.sessionId}::uuid
        AND s."user_id" = ${identity.userId}::uuid
        AND s."revoked_at" IS NULL
        AND s."created_at" <= c."now"
        AND s."expires_at" > c."now"
        AND s."created_at" +
          (
            ${SESSION_MAX_TTL_SECONDS}::integer *
            INTERVAL '1 second'
          ) > c."now"
        AND ${identity.expiresAt}::bigint >
          floor(extract(epoch FROM c."now"))
        AND ${identity.issuedAt}::bigint <=
          floor(extract(epoch FROM c."now"))
        AND ${identity.issuedAt}::bigint >=
          floor(extract(epoch FROM s."created_at"))
        AND u."status" = 'ACTIVE'
        AND u."global_role" IN ('STUDENT', 'TEACHER')
    `;
    if (sessions.length !== 1) {
      throw new UnauthorizedException('Invalid or expired authentication session');
    }
    return identity;
  }
}
