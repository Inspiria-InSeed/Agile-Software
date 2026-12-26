import { isEmail } from 'class-validator';

// The Render demo sends transactional emails over HTTPS. Never forward the
// API key to another host, log the response body or retry an ambiguous send.
export function createBrevoTransport(env: NodeJS.ProcessEnv) {
  const apiKey = env.BREVO_API_KEY;
  const sender = env.BREVO_SENDER_EMAIL?.trim();
  if (!apiKey || /[^\x21-\x7e]/.test(apiKey)) {
    throw new Error('BREVO_API_KEY is missing or invalid');
  }
  if (!sender || !isEmail(sender)) {
    throw new Error('BREVO_SENDER_EMAIL is missing or invalid');
  }

  const headers = {
    'api-key': apiKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  return {
    async verify() {
      // Optional diagnostic only. A send-only key may not have account read access.
      const response = await fetch('https://api.brevo.com/v3/account', {
        headers, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error('Email provider check failed');
    },

    async send(to: string, subject: string, text: string) {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          sender: { name: 'iNSEED Agile', email: sender },
          to: [{ email: to }],
          subject,
          textContent: text,
        }),
      });
      if (response.status !== 201) {
        await response.body?.cancel();
        throw new Error('Email provider rejected the request');
      }
      const result: unknown = await response.json();
      if (!result || typeof result !== 'object' || !('messageId' in result) ||
          typeof result.messageId !== 'string' || !result.messageId.trim()) {
        throw new Error('Missing delivery acknowledgement');
      }
    },
  };
}
