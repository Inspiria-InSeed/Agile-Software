
export function isRegistrationEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const flag = env.REGISTRATION_ENABLED;

  if (flag === undefined || flag === 'false') {
    return false;
  }

  if (flag !== 'true') {
    throw new Error(
      'REGISTRATION_ENABLED must be true or false',
    );
  }

  if (env.NODE_ENV !== 'development') {
    throw new Error(
      'Registration can currently be enabled only in development',
    );
  }

  return true;
}
