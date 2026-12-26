import { isLoginEnabled, getLoginAllowedOrigins } from './login-activation.config';
import { isRegistrationEnabled } from './registration-activation.config';
import { getTrustedDemoProxies } from './demo-proxy.config';

describe('Explicit public MVP demo configuration', () => {
  const env = {
    NODE_ENV: 'production', PUBLIC_DEMO_ENABLED: 'true',
    LOGIN_ENABLED: 'true', REGISTRATION_ENABLED: 'true',
    CORS_ORIGINS: 'https://agile.example.org',
  };
  it('allows only explicitly enabled, HTTPS same-origin demo configuration', () => {
    expect(isLoginEnabled(env)).toBe(true);
    expect(isRegistrationEnabled(env)).toBe(true);
    expect(getLoginAllowedOrigins(env)).toEqual(['https://agile.example.org']);
  });
  it.each(['', '*', 'http://agile.example.org', 'https://localhost', 'https://127.0.0.1', 'https://a.example.org,https://b.example.org', 'https://agile.example.org/path'])('rejects invalid demo origin %s', (origin) => {
    expect(() => isLoginEnabled({ ...env, CORS_ORIGINS: origin })).toThrow();
    expect(() => isRegistrationEnabled({ ...env, CORS_ORIGINS: origin })).toThrow();
  });
  it('does not enable production without opt-in', () => {
    expect(() => isLoginEnabled({ ...env, PUBLIC_DEMO_ENABLED: 'false' })).toThrow();
    expect(() => isRegistrationEnabled({ ...env, PUBLIC_DEMO_ENABLED: 'false' })).toThrow();
  });
  it('keeps proxy trust disabled unless exact addresses are explicitly configured', () => {
    expect(getTrustedDemoProxies(env)).toEqual([]);
    expect(getTrustedDemoProxies({ ...env, TRUSTED_PROXY_IPS: '127.0.0.1,10.0.0.10' })).toEqual(['127.0.0.1', '10.0.0.10']);
    expect(() => getTrustedDemoProxies({ ...env, TRUSTED_PROXY_IPS: '0.0.0.0/0' })).toThrow();
    expect(() => getTrustedDemoProxies({ ...env, TRUSTED_PROXY_IPS: '0.0.0.0' })).toThrow();
    expect(() => getTrustedDemoProxies({ ...env, NODE_ENV: 'development', TRUSTED_PROXY_IPS: '127.0.0.1' })).toThrow();
  });
});
