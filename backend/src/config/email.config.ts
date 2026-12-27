/**
 * FILE GUIDE
 * Reads and validates the SMTP environment configuration used to deliver registration OTP
 * emails.
 */

export interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export function getEmailConfig(): EmailConfig {
  const host = process.env.SMTP_HOST?.trim();
  const portValue = process.env.SMTP_PORT?.trim();
  const secureValue = process.env.SMTP_SECURE?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM?.trim();
  if (!host || /\s/.test(host)) {
    throw new Error('SMTP_HOST is missing or invalid');
  }
  if (portValue !== '465' && portValue !== '587') {
    throw new Error('SMTP_PORT must be 465 or 587');
  }
  const port = Number(portValue);
  if (secureValue !== 'true' && secureValue !== 'false') {
    throw new Error('SMTP_SECURE must be true or false');
  }
  const secure = secureValue === 'true';
  if (port === 465 && !secure) {
    throw new Error('SMTP port 465 requires SMTP_SECURE=true');
  }
  if (port === 587 && secure) {
    throw new Error('SMTP port 587 requires SMTP_SECURE=false');
  }
  if (!user || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
    throw new Error('SMTP_USER is missing or invalid');
  }
  if (!pass?.trim() || pass === 'replace-with-app-password') {
    throw new Error('SMTP_PASS is missing or invalid');
  }
  if (!from || /[\r\n]/.test(from)) {
    throw new Error('SMTP_FROM is missing or invalid');
  }
  return {
    host,
    port,
    secure,
    user,
    pass,
    from,
  };
}
