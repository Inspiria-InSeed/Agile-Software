/**
 * FILE GUIDE
 * Validates the login feature flag and development-only restrictions. Constructs an
 * explicit loopback origin allowlist for authentication.
 */

export function isLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = env.LOGIN_ENABLED;
  if (flag === undefined || flag === 'false') {
    return false;
  }
  if (flag !== 'true') {
    throw new Error('LOGIN_ENABLED must be true or false');
  }
  if (env.NODE_ENV !== 'development') {
    throw new Error('Login can currently be enabled only in development');
  }
  return true;
}

export function getLoginAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) ||
    port < 1 ||
    port > 65535) {
    throw new Error('Invalid development API port');
  }
  const origins = [
    `http://127.0.0.1:${port}`,
    `http://localhost:${port}`,
    ...(env.CORS_ORIGINS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  ];
  for (const origin of origins) {
    const url = new URL(origin);
    if (url.origin !== origin ||
      !['http:', 'https:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]']
        .includes(url.hostname)) {
      throw new Error('Development login requires explicit loopback origins');
    }
  }
  return [...new Set(origins)];
}
