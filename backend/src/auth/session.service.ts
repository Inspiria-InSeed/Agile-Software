import { SESSION_MAX_TTL_SECONDS } from '../config/auth.config';
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  getPasswordCredentialFingerprint,
} from './password-auth.service';
import type {
  VerifiedPasswordIdentity,
} from './password-auth.service';
import type {
  GoogleUserIdentity,
} from './google-auth.service';
import { TokenService } from './token.service';
import type {
  IssuedAccessToken,
} from './token.service';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  globalRole: 'STUDENT' | 'TEACHER';
  status: 'ACTIVE';
}
// <lowercase UUID>.<64 lowercase hex characters>, as
// produced by TokenService.generateRefreshToken().
const REFRESH_TOKEN_PATTERN =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{64})$/;

export interface LoginResponse
  extends IssuedAccessToken {
  user: AuthenticatedUser;
}

export interface CreatedLoginSession {
  response: LoginResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

type SessionIdentity =
  | ({
      method: 'password';
    } & VerifiedPasswordIdentity)
  | ({
      method: 'google';
    } & Pick<
      GoogleUserIdentity,
      'googleSubject' | 'email'
    >);

    // The locked session row plus the database clock.
interface LockedRefreshSession {
  id: string;
  userId: string;
  refreshHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  now: Date;
}
// What the refresh transaction decided. A reused token returns
// 'reused' instead of throwing, so the revocation is committed.
type RefreshOutcome =
  | { kind: 'rotated'; session: CreatedLoginSession }
  | { kind: 'reused' };
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async createPasswordSession(
    identity: VerifiedPasswordIdentity,
  ): Promise<CreatedLoginSession> {
    return this.createSession({
      method: 'password',
      userId: identity.userId,
      email: identity.email,
      credentialFingerprint:
        identity.credentialFingerprint,
    });
  }

  async createGoogleSession(
    identity: GoogleUserIdentity,
  ): Promise<CreatedLoginSession> {
    if (
      !identity.googleSubject ||
      !identity.email ||
      identity.googleSubject.includes('\u0000') ||
      identity.email.includes('\u0000') ||
      /[\uD800-\uDFFF]/u.test(
        identity.googleSubject,
      ) ||
      /[\uD800-\uDFFF]/u.test(identity.email)
    ) {
      throw this.invalidCredentials('google');
    }

    return this.createSession({
      method: 'google',
      googleSubject: identity.googleSubject,
      email: identity.email,
    });
  }

      async refreshSession(
    refreshToken: string | undefined,
  ): Promise<CreatedLoginSession> {
    // Reject malformed tokens before any database work.
    if (!this.isWellFormedRefreshToken(refreshToken)) {
      throw this.invalidRefreshSession();
    }

    // The token starts with its session ID (36 characters).
    const sessionId = refreshToken.slice(0, 36);

    // NEW: hash the presented token once, before the transaction.
    const presentedHash = Buffer.from(
      this.tokenService.hashRefreshToken(refreshToken),
      'hex',
    );

    // NEW: the transaction now returns an outcome instead of the session.
    const outcome = await this.prisma.$transaction(
      async (tx): Promise<RefreshOutcome> => {
        // Lock the session row so concurrent refreshes run
        // one at a time, and read the database clock.
        const rows = await tx.$queryRaw<LockedRefreshSession[]>`
          SELECT
            s."id",
            s."user_id" AS "userId",
            s."refresh_hash" AS "refreshHash",
            s."created_at" AS "createdAt",
            s."expires_at" AS "expiresAt",
            s."revoked_at" AS "revokedAt",
            clock_timestamp() AS "now"
          FROM "public"."auth_sessions" s
          WHERE s."id" = ${sessionId}::uuid
          FOR UPDATE
        `;

        const [session] = rows;

        if (!session) {
          throw this.invalidRefreshSession();
        }

        // Same rules as the access-token strategy: the session
        // must be unrevoked, unexpired and within its 30-day
        // maximum lifetime.
        const nowMs = session.now.getTime();
        const maximumExpiryMs =
          session.createdAt.getTime() +
          SESSION_MAX_TTL_SECONDS * 1000;

        if (
          session.revokedAt !== null ||
          session.expiresAt.getTime() <= nowMs ||
          maximumExpiryMs <= nowMs
        ) {
          throw this.invalidRefreshSession();
        }

        // NEW: compare with the stored hash in constant time.
        const storedHash = Buffer.from(session.refreshHash, 'hex');

        if (
          storedHash.length !== presentedHash.length ||
          !timingSafeEqual(storedHash, presentedHash)
        ) {
          // An old (already rotated) or forged token:
          // revoke the whole session (Decision 2).
          await tx.authSession.update({
            where: { id: sessionId },
            data: { revokedAt: session.now },
            select: { id: true },
          });

          // Return instead of throwing, so the revocation
          // is committed rather than rolled back.
          return { kind: 'reused' };
        }

        const account = await tx.user.findUnique({
          where: { id: session.userId },
          select: {
            id: true,
            name: true,
            email: true,
            globalRole: true,
            status: true,
          },
        });

                // The account must still be active with a permitted role
        // (same rules as the access-token strategy, Decision 5).
        if (
          !account ||
          account.status !== 'ACTIVE' ||
          (account.globalRole !== 'STUDENT' &&
            account.globalRole !== 'TEACHER')
        ) {
          throw this.invalidRefreshSession();
        }

        // Slide the idle expiry, never past the maximum lifetime.
        const expiresAt =
          this.tokenService.getRefreshExpiresAt(
            session.createdAt,
            session.now,
          );

        // Rotate: a new token replaces the stored hash in the same row.
        const refresh =
          this.tokenService.generateRefreshToken(sessionId);

        await tx.authSession.update({
          where: { id: sessionId },
          data: {
            refreshHash: refresh.refreshHash,
            expiresAt,
          },
          select: { id: true },
        });

        const access =
          await this.tokenService.issueAccessToken(
            account.id,
            sessionId,
            expiresAt,
            session.now,
          );

        const user: AuthenticatedUser = {
          id: account.id,
          name: account.name,
          email: account.email,
          globalRole: account.globalRole,
          status: 'ACTIVE',
        };

        // NEW: wrapped in an outcome object.
        return {
          kind: 'rotated',
          session: {
            response: { ...access, user },
            refreshToken: refresh.refreshToken,
            refreshExpiresAt: expiresAt,
          },
        };
      },
      {
        isolationLevel: 'ReadCommitted',
        maxWait: 10000,
        timeout: 10000,
      },
    );

    // NEW: throw only AFTER the transaction has committed.
    if (outcome.kind === 'reused') {
      throw this.invalidRefreshSession();
    }
    

    return outcome.session;
  }

    async revokeSession(
    refreshToken: string | undefined,
  ): Promise<void> {
    // Logout never fails: a missing or malformed token
    // simply has nothing to revoke (Decision 7).
    if (!this.isWellFormedRefreshToken(refreshToken)) {
      return;
    }

    const sessionId = refreshToken.slice(0, 36);
    const refreshHash =
      this.tokenService.hashRefreshToken(refreshToken);

    // One atomic statement. Only the current token can end its
    // session, and an earlier logout time is never overwritten.
    await this.prisma.$executeRaw`
      UPDATE "public"."auth_sessions"
      SET "revoked_at" = clock_timestamp()
      WHERE "id" = ${sessionId}::uuid
        AND "refresh_hash" = ${refreshHash}
        AND "revoked_at" IS NULL
    `;
  }

    async revokeAllSessions(userId: string): Promise<void> {
    // Logout of all devices (Decision 8). The caller has already
    // been authenticated with an access token, so the user ID is
    // trusted. Earlier logout times are never overwritten.
    await this.prisma.$executeRaw`
      UPDATE "public"."auth_sessions"
      SET "revoked_at" = clock_timestamp()
      WHERE "user_id" = ${userId}::uuid
        AND "revoked_at" IS NULL
    `;
  }

  private async createSession(
    identity: SessionIdentity,
  ): Promise<CreatedLoginSession> {
    return this.prisma.$transaction(
      async (tx) => {
        // Lock the account using its trusted
        // authentication identifier.
        const lockedRows =
          identity.method === 'password'
            ? await tx.$queryRaw<
                { id: string }[]
              >`
                SELECT "id"
                FROM "public"."users"
                WHERE "id" = ${identity.userId}::uuid
                FOR UPDATE
              `
            : await tx.$queryRaw<
                { id: string }[]
              >`
                SELECT "id"
                FROM "public"."users"
                WHERE "google_subject" =
                  ${identity.googleSubject}
                FOR UPDATE
              `;

        if (lockedRows.length !== 1) {
          throw this.invalidCredentials(
            identity.method,
          );
        }

        const account =
          await tx.user.findUnique({
            where: {
              id: lockedRows[0].id,
            },
            select: {
              id: true,
              name: true,
              email: true,
              passwordHash: true,
              googleSubject: true,
              globalRole: true,
              status: true,
            },
          });

        // Both authentication methods require
        // an existing, active, authorized account.
        if (
          !account ||
          account.email !== identity.email ||
          account.status !== 'ACTIVE' ||
          (
            account.globalRole !== 'STUDENT' &&
            account.globalRole !== 'TEACHER'
          )
        ) {
          throw this.invalidCredentials(
            identity.method,
          );
        }

        if (identity.method === 'password') {
          // Recheck the password credentials
          // after obtaining the account lock.
          if (
            account.id !== identity.userId ||
            !account.passwordHash ||
            getPasswordCredentialFingerprint(
              account.passwordHash,
            ) !== identity.credentialFingerprint
          ) {
            throw this.invalidCredentials(
              'password',
            );
          }
        } else {
          // Never link accounts automatically
          // or authenticate using email alone.
          if (
            !account.googleSubject ||
            account.googleSubject !==
              identity.googleSubject
          ) {
            throw this.invalidCredentials(
              'google',
            );
          }
        }

        // Use the database clock after acquiring
        // the account lock.
        const clockRows =
          await tx.$queryRaw<
            { now: Date }[]
          >`
            SELECT clock_timestamp() AS "now"
          `;

        const issuedAt =
          clockRows[0]?.now;

        if (
          !(issuedAt instanceof Date) ||
          !Number.isFinite(
            issuedAt.getTime(),
          )
        ) {
          throw new Error(
            'Unable to obtain database issuance time',
          );
        }

        const sessionId = randomUUID();

        const refresh =
          this.tokenService.generateRefreshToken(
            sessionId,
          );

        const expiresAt =
          this.tokenService.getRefreshExpiresAt(
            issuedAt,
          );

        // Persist only the refresh token hash
        // and session metadata.
        await tx.authSession.create({
          data: {
            id: sessionId,
            userId: account.id,
            refreshHash: refresh.refreshHash,
            createdAt: issuedAt,
            expiresAt,
            revokedAt: null,
          },
          select: {
            id: true,
          },
        });

        // Signing failures abort the transaction.
        const access =
          await this.tokenService.issueAccessToken(
            account.id,
            sessionId,
            expiresAt,
            issuedAt,
          );

        const user: AuthenticatedUser = {
          id: account.id,
          name: account.name,
          email: account.email,
          globalRole: account.globalRole,
          status: 'ACTIVE',
        };

        return {
          response: {
            ...access,
            user,
          },
          refreshToken:
            refresh.refreshToken,
          refreshExpiresAt: expiresAt,
        };
      },
      {
        isolationLevel: 'ReadCommitted',
        maxWait: 10000,
        timeout: 10000,
      },
    );
  }

  private invalidCredentials(
    method: 'password' | 'google',
  ): UnauthorizedException {
    return new UnauthorizedException(
      method === 'password'
        ? 'Invalid email or password'
        : 'Invalid Google credentials',
    );
  }
    private invalidRefreshSession(): UnauthorizedException {
    // One generic message for every refresh failure (Decision 3).
    return new UnauthorizedException(
      'Invalid or expired refresh session',
    );
  }
    // True when the value has the exact refresh-token format.
  private isWellFormedRefreshToken(
    refreshToken: string | undefined,
  ): refreshToken is string {
    return (
      typeof refreshToken === 'string' &&
      REFRESH_TOKEN_PATTERN.test(refreshToken)
    );
  }
}
