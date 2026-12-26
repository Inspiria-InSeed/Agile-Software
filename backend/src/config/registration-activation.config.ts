import { getLoginAllowedOrigins, isPublicDemoEnabled } from './login-activation.config';

/** Registration remains off unless explicitly enabled in a supported environment. */
export function isRegistrationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = env.REGISTRATION_ENABLED;
  if (flag === undefined || flag === 'false') return false;
  if (flag !== 'true') throw new Error('REGISTRATION_ENABLED must be true or false');
  if (env.NODE_ENV !== 'development' && !isPublicDemoEnabled(env)) {
    throw new Error('Registration can currently be enabled only in development or an explicit HTTPS demo');
  }
  if (isPublicDemoEnabled(env)) getLoginAllowedOrigins(env);
  return true;
}
