/**
 * FILE GUIDE
 * JWT and session configuration: signing secret, algorithm, issuer, audience and
 * token/session lifetimes. Secrets come from environment variables, not source code.
 */

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export const REFRESH_IDLE_TTL_SECONDS = 7 * 24 * 60 * 60;

export const SESSION_MAX_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface AuthConfig {
  jwtSecret: Buffer;
  jwtAlgorithm: 'HS256';
  jwtIssuer: string;
  jwtAudience: string;
  accessTokenTtlSeconds: number;
  refreshIdleTtlSeconds: number;
  sessionMaxTtlSeconds: number;
}

export function getAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const secret = env.JWT_SECRET;
  if (!secret ||
    !/^[a-fA-F0-9]{64}$/.test(secret)) {
    throw new Error('JWT_SECRET must contain 64 hexadecimal characters');
  }
  const expiresIn = env.JWT_EXPIRES_IN ?? '15m';
  if (expiresIn !== '15m') {
    throw new Error('JWT_EXPIRES_IN must be 15m');
  }
  return {
    jwtSecret: Buffer.from(secret, 'hex'),
    jwtAlgorithm: 'HS256',
    jwtIssuer: 'inseed-agile-api',
    jwtAudience: 'inseed-agile',
    accessTokenTtlSeconds: ACCESS_TOKEN_TTL_SECONDS,
    refreshIdleTtlSeconds: REFRESH_IDLE_TTL_SECONDS,
    sessionMaxTtlSeconds: SESSION_MAX_TTL_SECONDS,
  };
}
