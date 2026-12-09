import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import type { PrismaService } from '../prisma/prisma.service';
import { TokenService } from './token.service';
import type { AccessTokenClaims } from './token.service';
import { SessionService } from './session.service';

describe('SessionService refresh and logout', () => {
  const originalEnv = process.env;
  const testSecret = 'ab'.repeat(32);

  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const sessionId = '550e8400-e29b-41d4-a716-446655440001';

  const dayMs = 24 * 60 * 60 * 1000;
  const sessionCreatedAt = new Date('2026-12-08T10:00:00.000Z');
  const now = new Date('2026-12-09T10:00:00.000Z');

  // A well-formed refresh token whose hash is stored for the session.
  const currentRefreshToken = `${sessionId}.${'c'.repeat(64)}`;

  // Fake transaction client: only what refresh needs.
  const tx = {
    $queryRaw: jest.fn<
      (query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>
    >(),
    user: {
      findUnique: jest.fn<(args: unknown) => Promise<unknown>>(),
    },
    authSession: {
      update: jest.fn<(args: unknown) => Promise<unknown>>(),
    },
  };

  const transaction = jest.fn<
    (
      callback: (client: typeof tx) => Promise<unknown>,
      options?: unknown,
    ) => Promise<unknown>
  >();
    // Called only when the transaction callback finishes without
  // throwing, i.e. when Prisma would COMMIT instead of roll back.
  const transactionCommitted = jest.fn();

    // Fake prisma.$executeRaw: returns how many rows were changed.
  const executeRaw = jest.fn<
    (query: TemplateStringsArray, ...values: unknown[]) => Promise<number>
  >();

  const prisma = {
    $transaction: transaction,
    $executeRaw: executeRaw,
  } as unknown as PrismaService;

  let tokenService: TokenService;
  let service: SessionService;

    // An active account returned by tx.user.findUnique.
  const activeAccount = {
    id: userId,
    name: 'Test Student',
    email: 'student@inspiria.edu.in',
    globalRole: 'STUDENT',
    status: 'ACTIVE',
  };

  // A usable session row; each test overrides what it needs.
  function sessionRow(overrides: Record<string, unknown> = {}) {
    return {
      id: sessionId,
      userId,
      refreshHash: tokenService.hashRefreshToken(currentRefreshToken),
      createdAt: sessionCreatedAt,
      expiresAt: new Date(sessionCreatedAt.getTime() + 7 * dayMs),
      revokedAt: null,
      now,
      ...overrides,
    };
  }
  beforeEach(() => {
    // TokenService reads JWT_SECRET when it is created.
    process.env = {
      ...originalEnv,
      JWT_SECRET: testSecret,
    };

    jest.resetAllMocks();

    // Run the transaction callback with the fake client.
       transaction.mockImplementation(async (callback) => {
      const result = await callback(tx);
      // Reached only if the callback did not throw.
      transactionCommitted();
      return result;
    });

    tokenService = new TokenService(new JwtService());
    service = new SessionService(prisma, tokenService);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('refreshSession: malformed tokens', () => {
    it.each([
      ['missing', undefined],
      ['empty', ''],
      ['missing its secret', sessionId],
      ['not starting with a UUID', `not-a-uuid.${'a'.repeat(64)}`],
      ['too short', `${sessionId}.${'a'.repeat(63)}`],
      ['uppercase', `${sessionId}.${'A'.repeat(64)}`],
      ['with an extra part', `${sessionId}.${'a'.repeat(64)}.x`],
    ])(
      'should reject a token that is %s without touching the database',
      async (_label, token) => {
        const result = service.refreshSession(token);

        await expect(result).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        await expect(result).rejects.toThrow(
          'Invalid or expired refresh session',
        );

        expect(transaction).not.toHaveBeenCalled();
      },
    );
  });

  describe('refreshSession: valid token', () => {
        beforeEach(() => {
      tx.$queryRaw.mockResolvedValue([sessionRow()]);
      tx.user.findUnique.mockResolvedValue(activeAccount);
      tx.authSession.update.mockResolvedValue({ id: sessionId });
    });


    it('should rotate the refresh token, slide the expiry and issue a new access token', async () => {
      const result = await service.refreshSession(currentRefreshToken);

      const expectedExpiresAt = new Date(now.getTime() + 7 * dayMs);

      // 1. The session row is locked before it is read.
      const sql = tx.$queryRaw.mock.calls[0][0].join('');
      expect(sql).toContain('FOR UPDATE');

      // 2. A new refresh token for the same session.
      expect(result.refreshToken).toMatch(
        new RegExp(`^${sessionId}\\.[0-9a-f]{64}$`),
      );
      expect(result.refreshToken).not.toBe(currentRefreshToken);
      expect(result.refreshExpiresAt).toEqual(expectedExpiresAt);

      // 3. Only the new hash and the slid expiry are stored.
      expect(tx.authSession.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: sessionId },
          data: {
            refreshHash: tokenService.hashRefreshToken(result.refreshToken),
            expiresAt: expectedExpiresAt,
          },
        }),
      );

      // 4. Same response shape as login.
      expect(result.response).toEqual({
        accessToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: 900,
        user: {
          id: userId,
          name: 'Test Student',
          email: 'student@inspiria.edu.in',
          globalRole: 'STUDENT',
          status: 'ACTIVE',
        },
      });

      // 5. The access token belongs to this user and session.
      const claims = await new JwtService().verifyAsync<AccessTokenClaims>(
        result.response.accessToken,
        {
          secret: Buffer.from(testSecret, 'hex'),
          issuer: 'inseed-agile-api',
          audience: 'inseed-agile',
          // The fake clock is in the past, so skip the expiry check here.
          ignoreExpiration: true,
        },
      );

      expect(claims).toMatchObject({
        sub: userId,
        sid: sessionId,
        tokenUse: 'access',
      });
    });
      describe('refreshSession: unusable sessions', () => {
    beforeEach(() => {
      tx.user.findUnique.mockResolvedValue(activeAccount);
    });

    it.each([
      ['not found', () => []],
      [
        'revoked',
        () => [sessionRow({ revokedAt: new Date('2026-12-09T09:00:00.000Z') })],
      ],
      ['expired', () => [sessionRow({ expiresAt: now })]],
      [
        'past its 30-day maximum lifetime',
        () => [
          sessionRow({
            createdAt: new Date(now.getTime() - 31 * dayMs),
            expiresAt: new Date(now.getTime() + dayMs),
          }),
        ],
      ],
    ])(
      'should reject a session that is %s and change nothing',
      async (_label, rows) => {
        tx.$queryRaw.mockResolvedValue(rows());

        const result = service.refreshSession(currentRefreshToken);

        await expect(result).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        await expect(result).rejects.toThrow(
          'Invalid or expired refresh session',
        );

        // Nothing is written to the database.
        expect(tx.authSession.update).not.toHaveBeenCalled();
      },
    );
  });
  });
    describe('refreshSession: reused or wrong token', () => {
    // Same session ID, different secret: an old, already-rotated token.
    const oldRefreshToken = `${sessionId}.${'d'.repeat(64)}`;

    beforeEach(() => {
      tx.$queryRaw.mockResolvedValue([sessionRow()]);
      tx.user.findUnique.mockResolvedValue(activeAccount);
      tx.authSession.update.mockResolvedValue({ id: sessionId });
    });

    it('should revoke the session, keep the revocation and reject the request', async () => {
      const result = service.refreshSession(oldRefreshToken);

      await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(result).rejects.toThrow(
        'Invalid or expired refresh session',
      );

      // The session is revoked using the database clock, and
      // no new token is stored (only one update happens).
      expect(tx.authSession.update).toHaveBeenCalledTimes(1);
      expect(tx.authSession.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: sessionId },
          data: { revokedAt: now },
        }),
      );

      // The transaction finished normally, so the revocation
      // is committed rather than rolled back.
      expect(transactionCommitted).toHaveBeenCalledTimes(1);
    });
  });  describe('refreshSession: account no longer allowed', () => {
    beforeEach(() => {
      tx.$queryRaw.mockResolvedValue([sessionRow()]);
      tx.authSession.update.mockResolvedValue({ id: sessionId });
    });

    it.each([
      ['deleted', null],
      ['disabled', { ...activeAccount, status: 'DISABLED' }],
      ['pending approval', { ...activeAccount, status: 'PENDING' }],
      ['holding an unknown role', { ...activeAccount, globalRole: 'ADMIN' }],
    ])(
      'should reject a user whose account is %s and change nothing',
      async (_label, account) => {
        tx.user.findUnique.mockResolvedValue(account);

        const result = service.refreshSession(currentRefreshToken);

        await expect(result).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        await expect(result).rejects.toThrow(
          'Invalid or expired refresh session',
        );

        // No rotation happens.
        expect(tx.authSession.update).not.toHaveBeenCalled();
      },
    );
  });
    describe('revokeSession (logout)', () => {
    it.each([
      ['missing', undefined],
      ['malformed', 'not-a-refresh-token'],
    ])(
      'should succeed without touching the database for a %s token',
      async (_label, token) => {
        await expect(service.revokeSession(token)).resolves.toBeUndefined();

        expect(executeRaw).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
      },
    );

    it('should revoke the matching, unrevoked session using the database clock', async () => {
      executeRaw.mockResolvedValue(1);

      await expect(
        service.revokeSession(currentRefreshToken),
      ).resolves.toBeUndefined();

      expect(executeRaw).toHaveBeenCalledTimes(1);

      const [query, ...values] = executeRaw.mock.calls[0];
      const sql = query.join('?');

      expect(sql).toContain('UPDATE "public"."auth_sessions"');
      expect(sql).toContain('clock_timestamp()');
      expect(sql).toContain('"revoked_at" IS NULL');

      // Matches by session ID AND the current token's hash.
      expect(values).toHaveLength(2);
      expect(values).toEqual(
        expect.arrayContaining([
          sessionId,
          tokenService.hashRefreshToken(currentRefreshToken),
        ]),
      );
    });

    it('should still succeed when nothing matched (already logged out or old token)', async () => {
      executeRaw.mockResolvedValue(0);

      await expect(
        service.revokeSession(currentRefreshToken),
      ).resolves.toBeUndefined();
    });
  });
    describe('revokeAllSessions (logout of all devices)', () => {
    it('should revoke every unrevoked session of the user using the database clock', async () => {
      executeRaw.mockResolvedValue(3);

      await expect(
        service.revokeAllSessions(userId),
      ).resolves.toBeUndefined();

      expect(executeRaw).toHaveBeenCalledTimes(1);

      const [query, ...values] = executeRaw.mock.calls[0];
      const sql = query.join('?');

      expect(sql).toContain('UPDATE "public"."auth_sessions"');
      expect(sql).toContain('clock_timestamp()');
      expect(sql).toContain('"user_id" =');
      expect(sql).toContain('"revoked_at" IS NULL');

      // Only the user ID is used: every session of this user.
      expect(values).toEqual([userId]);
    });

    it('should succeed when the user has no active sessions', async () => {
      executeRaw.mockResolvedValue(0);

      await expect(
        service.revokeAllSessions(userId),
      ).resolves.toBeUndefined();
    });
  });
});