
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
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
}
