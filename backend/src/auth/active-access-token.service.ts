import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  SESSION_MAX_TTL_SECONDS,
} from '../config/auth.config';
import {
  AccessTokenVerificationService,
} from './access-token-verification.service';
import type {
  VerifiedAccessIdentity,
} from './access-token-verification.service';

export interface AuthenticatedAccessIdentity
  extends VerifiedAccessIdentity {
  id: string;
  email: string;
  globalRole: string;
  status: string;
}

@Injectable()
export class ActiveAccessTokenService {
  constructor(
    private readonly verification:
      AccessTokenVerificationService,
    private readonly prisma: PrismaService,
  ) {}

  async verifyAuthorization(
    authorization: string | undefined,
  ): Promise<AuthenticatedAccessIdentity> {
    const identity =
      await this.verification.verifyAuthorization(
        authorization,
      );

    const accounts = await this.prisma.$queryRaw<
      {
        id: string;
        email: string;
        globalRole: string;
        status: string;
      }[]
    >`
      WITH verification_clock AS (
        SELECT statement_timestamp() AS "now"
      )
      SELECT u."id", u."email",
        u."global_role" AS "globalRole", u."status"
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

    if (
      accounts.length !== 1 ||
      accounts[0].id !== identity.userId
    ) {
      throw new UnauthorizedException(
        'Invalid or expired authentication session',
      );
    }

    const account = accounts[0];

    return {
      ...identity,
      id: account.id,
      email: account.email,
      globalRole: account.globalRole,
      status: account.status,
    };
  }
}
