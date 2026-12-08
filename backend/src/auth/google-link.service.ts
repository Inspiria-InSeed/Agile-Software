
import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import {
  SESSION_MAX_TTL_SECONDS,
} from '../config/auth.config';
import {
  AccessTokenVerificationService,
} from './access-token-verification.service';
import {
  GoogleAuthService,
} from './google-auth.service';
import type {
  GoogleUserIdentity,
} from './google-auth.service';
import {
  GoogleIdTokenDto,
} from './dto/google-id-token.dto';

interface LockedSession {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface GoogleLinkResponse {
  googleLinked: true;
}

@Injectable()
export class GoogleLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessTokenVerification:
      AccessTokenVerificationService,
    private readonly googleAuthService:
      GoogleAuthService,
  ) {}

  async link(
    authorization: string | undefined,
    dto: GoogleIdTokenDto,
  ): Promise<GoogleLinkResponse> {
    // Never obtain the user ID from the request body.
    const accessIdentity =
      await this.accessTokenVerification
        .verifyAuthorization(
          authorization,
        );

    // Perform external Google verification before
    // acquiring database transaction locks.
    const googleIdentity =
      await this.verifyGoogleIdentity(
        dto.idToken,
      );

    try {
      return await this.prisma.$transaction(
        async (tx): Promise<GoogleLinkResponse> => {
          // Lock the user before locking the session.
          const lockedUsers =
            await tx.$queryRaw<
              { id: string }[]
            >`
              SELECT "id"
              FROM "public"."users"
              WHERE "id" =
                ${accessIdentity.userId}::uuid
              FOR UPDATE
            `;

          if (lockedUsers.length !== 1) {
            throw this.invalidSession();
          }

          const account =
            await tx.user.findUnique({
              where: {
                id: accessIdentity.userId,
              },
              select: {
                id: true,
                email: true,
                googleSubject: true,
                globalRole: true,
                status: true,
              },
            });

          if (
            !account ||
            account.status !== 'ACTIVE' ||
            (
              account.globalRole !== 'STUDENT' &&
              account.globalRole !== 'TEACHER'
            )
          ) {
            throw this.invalidSession();
          }

          // Confirm that the session belongs to
          // the user identified by the access token.
          const sessions =
            await tx.$queryRaw<
              LockedSession[]
            >`
              SELECT
                "id",
                "user_id" AS "userId",
                "created_at" AS "createdAt",
                "expires_at" AS "expiresAt",
                "revoked_at" AS "revokedAt"
              FROM "public"."auth_sessions"
              WHERE "id" =
                ${accessIdentity.sessionId}::uuid
                AND "user_id" =
                  ${accessIdentity.userId}::uuid
              FOR UPDATE
            `;

          if (sessions.length !== 1) {
            throw this.invalidSession();
          }

          const session = sessions[0];

          // Obtain database time after acquiring
          // all necessary transaction locks.
          const clockRows =
            await tx.$queryRaw<
              { now: Date }[]
            >`
              SELECT clock_timestamp() AS "now"
            `;

          const now = clockRows[0]?.now;

          if (
            !(now instanceof Date) ||
            !Number.isFinite(now.getTime())
          ) {
            throw new Error(
              'Unable to obtain database verification time',
            );
          }

          const nowMs = now.getTime();

          const nowSeconds =
            Math.floor(nowMs / 1000);

          const sessionCreatedMs =
            session.createdAt.getTime();

          const sessionExpiresMs =
            session.expiresAt.getTime();

          const maximumSessionExpiry =
            sessionCreatedMs +
            SESSION_MAX_TTL_SECONDS * 1000;

          // Recheck both session and JWT validity
          // before modifying account credentials.
          if (
            session.id !==
              accessIdentity.sessionId ||
            session.userId !==
              accessIdentity.userId ||
            session.revokedAt !== null ||
            !Number.isFinite(sessionCreatedMs) ||
            !Number.isFinite(sessionExpiresMs) ||
            sessionCreatedMs > nowMs ||
            sessionExpiresMs <= nowMs ||
            maximumSessionExpiry <= nowMs ||
            accessIdentity.expiresAt <= nowSeconds ||
            accessIdentity.issuedAt > nowSeconds ||
            accessIdentity.issuedAt <
              Math.floor(sessionCreatedMs / 1000)
          ) {
            throw this.invalidSession();
          }

          // Google identity must match the
          // existing registered account email.
          if (
            account.email !== googleIdentity.email
          ) {
            throw new ForbiddenException(
              'Google account cannot be linked',
            );
          }

          // Repeating the same operation is safe.
          if (
            account.googleSubject ===
            googleIdentity.googleSubject
          ) {
            return {
              googleLinked: true,
            };
          }

          // Never replace an existing Google link.
          if (
            account.googleSubject !== null
          ) {
            throw new ConflictException(
              'Google account cannot be linked',
            );
          }

          // The database unique index prevents
          // a Google identity from being linked
          // to multiple accounts.
          await tx.user.update({
            where: {
              id: account.id,
            },
            data: {
              googleSubject:
                googleIdentity.googleSubject,
            },
            select: {
              id: true,
            },
          });

          return {
            googleLinked: true,
          };
        },
        {
          isolationLevel: 'ReadCommitted',
          maxWait: 10000,
          timeout: 10000,
        },
      );
    } catch (error) {
      // Handle concurrent linking attempts and
      // existing Google subject conflicts safely.
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Google account cannot be linked',
        );
      }

      throw error;
    }
  }

  private async verifyGoogleIdentity(
    idToken: string,
  ): Promise<GoogleUserIdentity> {
    let identity: GoogleUserIdentity;

    try {
      identity =
        await this.googleAuthService
          .verifyIdToken(idToken);
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ForbiddenException
      ) {
        throw new UnauthorizedException(
          'Invalid Google credentials',
        );
      }

      throw error;
    }

    if (
      typeof identity.googleSubject !== 'string' ||
      typeof identity.email !== 'string' ||
      !identity.googleSubject ||
      !identity.email ||
      identity.googleSubject.includes('\u0000') ||
      identity.email.includes('\u0000') ||
      /[\uD800-\uDFFF]/u.test(
        identity.googleSubject,
      ) ||
      /[\uD800-\uDFFF]/u.test(
        identity.email,
      )
    ) {
      throw new UnauthorizedException(
        'Invalid Google credentials',
      );
    }

    return identity;
  }

  private invalidSession(): UnauthorizedException {
    return new UnauthorizedException(
      'Invalid or expired authentication session',
    );
  }
}
