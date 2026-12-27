/** Explicit development or opt-in HTTPS demo activation. */
export function isPublicDemoEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' && env.PUBLIC_DEMO_ENABLED === 'true';
}

export function isLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = env.LOGIN_ENABLED;
  if (flag === undefined || flag === 'false') return false;
  if (flag !== 'true') throw new Error('LOGIN_ENABLED must be true or false');
  if (env.NODE_ENV !== 'development' && !isPublicDemoEnabled(env)) {
    throw new Error('Login requires development or explicit HTTPS demo activation');
  }
  if (isPublicDemoEnabled(env)) getLoginAllowedOrigins(env);
  return true;
}

export function getLoginAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid API port');
  }
  const configured = (env.CORS_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  const loopback = ['localhost', '127.0.0.1', '[::1]'];
  if (isPublicDemoEnabled(env)) {
    // The deployment is an HTTPS reverse proxy serving both the SPA and /api.
    // Do not accept wildcards, plaintext or loopback demo origins.
    if (configured.length !== 1) throw new Error('Public demo requires exactly one HTTPS application origin');
    const origin = configured[0];
    const url = new URL(origin);
    if (url.origin !== origin || url.protocol !== 'https:' ||
      loopback.includes(url.hostname) || url.hostname.endsWith('.localhost') ||
      url.hostname.endsWith('.') || url.hostname.startsWith('127.') ||
      url.username || url.password) {
      throw new Error('Public demo requires exactly one HTTPS application origin');
    }
    return configured;
  }
  const origins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`, ...configured];
  for (const origin of origins) {
    const url = new URL(origin);
    if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol) ||
      !loopback.includes(url.hostname)) {
      throw new Error('Development login requires explicit loopback origins');
    }
  }
  return [...new Set(origins)];
}
