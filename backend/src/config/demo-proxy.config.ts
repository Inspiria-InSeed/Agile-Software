import { isIP } from 'node:net';
import { isPublicDemoEnabled } from './login-activation.config';

export function getTrustedDemoProxies(env: NodeJS.ProcessEnv = process.env): string[] {
  const addresses = (env.TRUSTED_PROXY_IPS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (!addresses.length) return [];
  if (!isPublicDemoEnabled(env) || addresses.some((ip) => !isIP(ip) || ip === '0.0.0.0' || ip === '::')) {
    throw new Error('TRUSTED_PROXY_IPS requires explicit public demo activation and exact proxy IP addresses');
  }
  return [...new Set(addresses)];
}
