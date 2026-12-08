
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

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async createPasswordSession(
    identity: VerifiedPasswordIdentity,
  ): Promise<CreatedLoginSession> {
    return this.prisma.$transaction(
      async (tx) => {
        // Prevent concurrent account modifications
        // while creating the authentication session.
        const lockedRows = await tx.$queryRaw<
          { id: string }[]
        >`
          SELECT "id"
          FROM "public"."users"
          WHERE "id" = ${identity.userId}::uuid
          FOR UPDATE
        `;

        if (lockedRows.length !== 1) {
          throw this.invalidCredentials();
        }

        // Recheck account state after obtaining the lock.
        const account =
          await tx.user.findUnique({
            where: {
              id: identity.userId,
            },
            select: {
              id: true,
              name: true,
              email: true,
              passwordHash: true,
              globalRole: true,
              status: true,
            },
          });

        if (
          !account ||
          account.email !== identity.email ||
          account.status !== 'ACTIVE' ||
          (
            account.globalRole !== 'STUDENT' &&
            account.globalRole !== 'TEACHER'
          ) ||
          !account.passwordHash
        ) {
          throw this.invalidCredentials();
        }

        // Refuse session creation if the password
        // changed after successful authentication.
        const currentFingerprint =
          getPasswordCredentialFingerprint(
            account.passwordHash,
          );

        if (
          currentFingerprint !==
          identity.credentialFingerprint
        ) {
          throw this.invalidCredentials();
        }

        // Obtain the authoritative database time
        // after acquiring the account lock.
        const clockRows = await tx.$queryRaw<
          { now: Date }[]
        >`
          SELECT clock_timestamp() AS "now"
        `;

        const issuedAt = clockRows[0]?.now;

        if (
          !(issuedAt instanceof Date) ||
          !Number.isFinite(issuedAt.getTime())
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

        // Store only the refresh token hash.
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

        // If signing fails, the transaction rolls back.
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

        // The response is safe for JSON serialization.
        // The refresh token must be delivered separately
        // through the authentication cookie.
        return {
          response: {
            ...access,
            user,
          },
          refreshToken: refresh.refreshToken,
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

  private invalidCredentials(): UnauthorizedException {
    return new UnauthorizedException(
      'Invalid email or password',
    );
  }
}
