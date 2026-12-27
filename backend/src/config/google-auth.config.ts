/**
 * FILE GUIDE
 * Reads the Google OAuth client ID, permitted institutional domain and development-only
 * exception settings.
 */

export interface GoogleAuthConfig {
  clientId: string;
  allowedDomain: string;
  devAllowedEmail: string | null;
}

export function getGoogleAuthConfig(): GoogleAuthConfig {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const allowedDomain = process.env.GOOGLE_ALLOWED_DOMAIN
    ?.trim()
    .toLowerCase();
  const devAllowedEmail = process.env.GOOGLE_DEV_ALLOWED_EMAIL
    ?.trim()
    .toLowerCase();
  if (!clientId ||
    !/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw new Error('GOOGLE_CLIENT_ID is missing or invalid');
  }
  if (allowedDomain !== 'inspiria.edu.in') {
    throw new Error('GOOGLE_ALLOWED_DOMAIN is missing or invalid');
  }
  const isDevelopment = process.env.NODE_ENV === 'development';
  if (isDevelopment &&
    devAllowedEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(devAllowedEmail)) {
    throw new Error('GOOGLE_DEV_ALLOWED_EMAIL is invalid');
  }
  return {
    clientId,
    allowedDomain,
    devAllowedEmail: isDevelopment
      ? devAllowedEmail || null
      : null,
  };
}
