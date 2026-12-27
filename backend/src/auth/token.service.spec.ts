/**
 * TEST GUIDE
 * Automated tests for token.service. Covered suites: TokenService; Access token generation;
 * Refresh token generation; Session expiration calculations. Arrange inputs/mocks, execute
 * the behavior and assert the expected result. These tests document the existing contract;
 * they do not change the application.
 */


import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import {
  TokenService,
} from './token.service';
import type {
  AccessTokenClaims,
} from './token.service';

describe('TokenService', () => {
  const originalEnv = process.env;

  // Test-only signing key.
  const testSecret = 'ab'.repeat(32);

  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const sessionId =
    '550e8400-e29b-41d4-a716-446655440001';

  const otherSessionId =
    '550e8400-e29b-41d4-a716-446655440002';

  const issuedAt = new Date(
    '2026-12-08T10:00:00.000Z',
  );

  const issuedAtSeconds =
    Math.floor(issuedAt.getTime() / 1000);

  const sessionExpiresAt = new Date(
    '2026-12-15T10:00:00.000Z',
  );

  const dayMs =
    24 * 60 * 60 * 1000;

  let jwtService: JwtService;
  let service: TokenService;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      JWT_SECRET: testSecret,
      JWT_EXPIRES_IN: '15m',
    };

    jwtService = new JwtService();

    service = new TokenService(
      jwtService,
    );
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  function issueToken() {
    return service.issueAccessToken(
      userId,
      sessionId,
      sessionExpiresAt,
      issuedAt,
    );
  }

  function verifyToken(
    token: string,
    clockTimestamp = issuedAtSeconds,
  ) {
    return jwtService.verifyAsync<
      AccessTokenClaims
    >(token, {
      secret: Buffer.from(
        testSecret,
        'hex',
      ),
      algorithms: ['HS256'],
      issuer: 'inseed-agile-api',
      audience: 'inseed-agile',
      clockTimestamp,
    });
  }

  describe('Access token generation', () => {
    it('should issue a valid signed JWT', async () => {
      const result = await issueToken();

      expect(result.accessToken)
        .toMatch(
          /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
        );

      await expect(
        verifyToken(result.accessToken),
      ).resolves.toBeDefined();
    });

    it('should return the Bearer token type', async () => {
      const result = await issueToken();

      expect(result.tokenType)
        .toBe('Bearer');
    });

    it('should return a fifteen-minute access token lifetime', async () => {
      const result = await issueToken();

      expect(result.expiresIn)
        .toBe(900);
    });

    it('should include the correct user and session identifiers', async () => {
      const result = await issueToken();

      const claims = await verifyToken(
        result.accessToken,
      );

      expect(claims.sub)
        .toBe(userId);

      expect(claims.sid)
        .toBe(sessionId);
    });

    it('should include the correct token purpose', async () => {
      const result = await issueToken();

      const claims = await verifyToken(
        result.accessToken,
      );

      expect(claims.tokenUse)
        .toBe('access');
    });

    it('should include the configured issuer and audience', async () => {
      const result = await issueToken();

      const claims = await verifyToken(
        result.accessToken,
      );

      expect(claims.iss)
        .toBe('inseed-agile-api');

      expect(claims.aud)
        .toBe('inseed-agile');
    });

    it('should include the correct issuance and expiration timestamps', async () => {
      const result = await issueToken();

      const claims = await verifyToken(
        result.accessToken,
      );

      expect(claims.iat)
        .toBe(issuedAtSeconds);

      expect(claims.exp)
        .toBe(issuedAtSeconds + 900);
    });

    it('should generate unique JWT identifiers', async () => {
      const first = await issueToken();

      const second = await issueToken();

      const firstClaims = await verifyToken(
        first.accessToken,
      );

      const secondClaims = await verifyToken(
        second.accessToken,
      );

      expect(firstClaims.jti)
        .not.toBe(secondClaims.jti);

      expect(first.accessToken)
        .not.toBe(second.accessToken);
    });

    it('should contain only approved JWT claims', async () => {
      const result = await issueToken();

      const claims = await verifyToken(
        result.accessToken,
      );

      expect(
        Object.keys(claims).sort(),
      ).toEqual(
        [
          'sub',
          'sid',
          'jti',
          'tokenUse',
          'iss',
          'aud',
          'iat',
          'exp',
        ].sort(),
      );
    });

    it('should cap access token expiry at session expiry', async () => {
      const shortExpiry = new Date(
        issuedAt.getTime() + 60_000,
      );

      const result =
        await service.issueAccessToken(
          userId,
          sessionId,
          shortExpiry,
          issuedAt,
        );

      const claims = await verifyToken(
        result.accessToken,
      );

      expect(result.expiresIn)
        .toBe(60);

      expect(claims.exp)
        .toBe(issuedAtSeconds + 60);
    });

    it('should reject token issuance for an expired session', async () => {
      const expiredAt = new Date(
        issuedAt.getTime() - 1000,
      );

      await expect(
        service.issueAccessToken(
          userId,
          sessionId,
          expiredAt,
          issuedAt,
        ),
      ).rejects.toThrow(
        'Cannot issue a token for an expired session',
      );
    });

    it('should reject token issuance at the session expiry boundary', async () => {
      await expect(
        service.issueAccessToken(
          userId,
          sessionId,
          issuedAt,
          issuedAt,
        ),
      ).rejects.toThrow(
        'Cannot issue a token for an expired session',
      );
    });

    it('should reject an invalid user identifier', async () => {
      await expect(
        service.issueAccessToken(
          'invalid-user-id',
          sessionId,
          sessionExpiresAt,
          issuedAt,
        ),
      ).rejects.toThrow(
        'Invalid authentication identifier',
      );
    });

    it('should reject an invalid session identifier', async () => {
      await expect(
        service.issueAccessToken(
          userId,
          'invalid-session-id',
          sessionExpiresAt,
          issuedAt,
        ),
      ).rejects.toThrow(
        'Invalid authentication identifier',
      );
    });

    it('should reject invalid timestamps', async () => {
      await expect(
        service.issueAccessToken(
          userId,
          sessionId,
          new Date(NaN),
          issuedAt,
        ),
      ).rejects.toThrow(
        'Invalid token issuance timestamps',
      );
    });

    it('should accept a token before its expiration', async () => {
      const result = await issueToken();

      await expect(
        verifyToken(
          result.accessToken,
          issuedAtSeconds + 899,
        ),
      ).resolves.toBeDefined();
    });

    it('should reject a token at its expiration boundary', async () => {
      const result = await issueToken();

      await expect(
        verifyToken(
          result.accessToken,
          issuedAtSeconds + 900,
        ),
      ).rejects.toThrow();
    });

    it('should reject a token verified using a different signing key', async () => {
      const result = await issueToken();

      await expect(
        jwtService.verifyAsync(
          result.accessToken,
          {
            secret: Buffer.from(
              'cd'.repeat(32),
              'hex',
            ),
            algorithms: ['HS256'],
            clockTimestamp:
              issuedAtSeconds,
          },
        ),
      ).rejects.toThrow();
    });

    it('should reject a token with a modified signature', async () => {
      const result = await issueToken();

      const [
        header,
        payload,
        signature,
      ] = result.accessToken.split('.');

      const replacement =
        signature[0] === 'A' ? 'B' : 'A';

      const modifiedToken =
        `${header}.${payload}.${replacement}${signature.slice(1)}`;

      await expect(
        verifyToken(modifiedToken),
      ).rejects.toThrow();
    });

    it('should reject a token for an incorrect audience', async () => {
      const result = await issueToken();

      await expect(
        jwtService.verifyAsync(
          result.accessToken,
          {
            secret: Buffer.from(
              testSecret,
              'hex',
            ),
            algorithms: ['HS256'],
            audience: 'other-application',
            clockTimestamp:
              issuedAtSeconds,
          },
        ),
      ).rejects.toThrow();
    });

    it('should reject a token from an incorrect issuer', async () => {
      const result = await issueToken();

      await expect(
        jwtService.verifyAsync(
          result.accessToken,
          {
            secret: Buffer.from(
              testSecret,
              'hex',
            ),
            algorithms: ['HS256'],
            issuer: 'other-api',
            clockTimestamp:
              issuedAtSeconds,
          },
        ),
      ).rejects.toThrow();
    });

    it('should reject an unexpected signing algorithm', async () => {
      const result = await issueToken();

      await expect(
        jwtService.verifyAsync(
          result.accessToken,
          {
            secret: Buffer.from(
              testSecret,
              'hex',
            ),
            algorithms: ['HS512'],
            clockTimestamp:
              issuedAtSeconds,
          },
        ),
      ).rejects.toThrow();
    });
  });

  describe('Refresh token generation', () => {
    it('should generate a token containing the session identifier', () => {
      const result =
        service.generateRefreshToken(
          sessionId,
        );

      const [
        tokenSessionId,
        secret,
      ] = result.refreshToken.split('.');

      expect(tokenSessionId)
        .toBe(sessionId);

      expect(secret)
        .toMatch(/^[a-f0-9]{64}$/);
    });

    it('should generate a 256-bit refresh secret', () => {
      const result =
        service.generateRefreshToken(
          sessionId,
        );

      const secret =
        result.refreshToken.split('.')[1];

      expect(
        Buffer.from(secret, 'hex'),
      ).toHaveLength(32);
    });

    it('should generate a unique refresh token on every issuance', () => {
      const tokens = new Set<string>();

      for (
        let index = 0;
        index < 100;
        index++
      ) {
        tokens.add(
          service.generateRefreshToken(
            sessionId,
          ).refreshToken,
        );
      }

      expect(tokens.size)
        .toBe(100);
    });

    it('should generate a valid SHA-256 refresh hash', () => {
      const result =
        service.generateRefreshToken(
          sessionId,
        );

      expect(result.refreshHash)
        .toMatch(/^[a-f0-9]{64}$/);

      expect(result.refreshHash)
        .not.toBe(result.refreshToken);
    });

    it('should hash the entire refresh token', () => {
      const result =
        service.generateRefreshToken(
          sessionId,
        );

      const expectedHash =
        createHash('sha256')
          .update(
            result.refreshToken,
            'utf8',
          )
          .digest('hex');

      expect(result.refreshHash)
        .toBe(expectedHash);
    });

    it('should reproduce the hash of an existing refresh token', () => {
      const result =
        service.generateRefreshToken(
          sessionId,
        );

      expect(
        service.hashRefreshToken(
          result.refreshToken,
        ),
      ).toBe(result.refreshHash);
    });

    it('should produce a different hash after token rotation', () => {
      const first =
        service.generateRefreshToken(
          sessionId,
        );

      const replacement =
        service.generateRefreshToken(
          sessionId,
        );

      expect(first.refreshHash)
        .not.toBe(replacement.refreshHash);
    });

    it('should bind the refresh hash to its session identifier', () => {
      const result =
        service.generateRefreshToken(
          sessionId,
        );

      const secret =
        result.refreshToken.split('.')[1];

      const modifiedToken =
        `${otherSessionId}.${secret}`;

      expect(
        service.hashRefreshToken(
          modifiedToken,
        ),
      ).not.toBe(result.refreshHash);
    });

    it('should reject invalid session identifiers', () => {
      expect(() =>
        service.generateRefreshToken(
          'invalid-session-id',
        ),
      ).toThrow(
        'Invalid authentication identifier',
      );
    });

    it('should reject a session identifier containing whitespace', () => {
      expect(() =>
        service.generateRefreshToken(
          `${sessionId}\n`,
        ),
      ).toThrow(
        'Invalid authentication identifier',
      );
    });
  });

  describe('Session expiration calculations', () => {
    it('should calculate the initial seven-day refresh expiry', () => {
      const expiry =
        service.getRefreshExpiresAt(
          issuedAt,
        );

      expect(expiry.getTime())
        .toBe(
          issuedAt.getTime() + 7 * dayMs,
        );
    });

    it('should extend the expiry by seven days after a successful refresh', () => {
      const refreshTime = new Date(
        issuedAt.getTime() + 5 * dayMs,
      );

      const expiry =
        service.getRefreshExpiresAt(
          issuedAt,
          refreshTime,
        );

      expect(expiry.getTime())
        .toBe(
          issuedAt.getTime() + 12 * dayMs,
        );
    });

    it('should not extend a session beyond thirty days', () => {
      const refreshTime = new Date(
        issuedAt.getTime() + 28 * dayMs,
      );

      const expiry =
        service.getRefreshExpiresAt(
          issuedAt,
          refreshTime,
        );

      expect(expiry.getTime())
        .toBe(
          issuedAt.getTime() + 30 * dayMs,
        );
    });

    it('should reject extension at the maximum session lifetime', () => {
      const refreshTime = new Date(
        issuedAt.getTime() + 30 * dayMs,
      );

      expect(() =>
        service.getRefreshExpiresAt(
          issuedAt,
          refreshTime,
        ),
      ).toThrow(
        'Maximum session lifetime exceeded',
      );
    });

    it('should reject extension after the maximum session lifetime', () => {
      const refreshTime = new Date(
        issuedAt.getTime() + 31 * dayMs,
      );

      expect(() =>
        service.getRefreshExpiresAt(
          issuedAt,
          refreshTime,
        ),
      ).toThrow(
        'Maximum session lifetime exceeded',
      );
    });

    it('should reject refresh timestamps before session creation', () => {
      const refreshTime = new Date(
        issuedAt.getTime() - 1000,
      );

      expect(() =>
        service.getRefreshExpiresAt(
          issuedAt,
          refreshTime,
        ),
      ).toThrow(
        'Invalid session timestamps',
      );
    });

    it('should reject an invalid session creation date', () => {
      expect(() =>
        service.getRefreshExpiresAt(
          new Date(NaN),
          issuedAt,
        ),
      ).toThrow(
        'Invalid session timestamps',
      );
    });

    it('should reject an invalid refresh timestamp', () => {
      expect(() =>
        service.getRefreshExpiresAt(
          issuedAt,
          new Date(NaN),
        ),
      ).toThrow(
        'Invalid session timestamps',
      );
    });

    it('should not mutate the supplied session dates', () => {
      const createdAt = new Date(
        issuedAt.getTime(),
      );

      const originalTimestamp =
        createdAt.getTime();

      service.getRefreshExpiresAt(
        createdAt,
      );

      expect(createdAt.getTime())
        .toBe(originalTimestamp);
    });
  });

  describe('Signing configuration', () => {
    it('should reject initialization without a JWT signing key', () => {
      delete process.env.JWT_SECRET;

      expect(() =>
        new TokenService(jwtService),
      ).toThrow(
        'JWT_SECRET must contain 64 hexadecimal characters',
      );
    });

    it('should reject an invalid JWT signing key', () => {
      process.env.JWT_SECRET =
        'invalid-secret';

      expect(() =>
        new TokenService(jwtService),
      ).toThrow(
        'JWT_SECRET must contain 64 hexadecimal characters',
      );
    });
  });
});
