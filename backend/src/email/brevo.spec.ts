import { ServiceUnavailableException } from '@nestjs/common';
import { EmailService } from './email.service';

describe('Registration email via HTTPS', () => {
  const original = process.env;
  const email = 'student@inspiria.edu.in';
  beforeEach(() => {
    process.env = {
      EMAIL_PROVIDER: 'brevo',
      BREVO_API_KEY: 'test-key',
      BREVO_SENDER_EMAIL: 'teacher@example.org',
    };
  });
  afterEach(() => {
    process.env = original;
    jest.restoreAllMocks();
  });

  it('sends once to the student and preserves leading zeroes without SMTP', async () => {
    const send = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ messageId: 'accepted' }, { status: 201 }),
    );
    await new EmailService().sendRegistrationOtp(email, '012345');
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options).toMatchObject({
      method: 'POST', redirect: 'error', headers: { 'api-key': 'test-key' },
    });
    expect(options?.signal).toBeDefined();
    if (typeof options?.body !== 'string') throw new Error('Expected a JSON body');
    expect(JSON.parse(options.body)).toMatchObject({
      sender: { email: 'teacher@example.org' },
      to: [{ email }],
      textContent: expect.stringContaining('012345'),
    });
  });

  it.each([401, 429, 503, 201])('fails closed on rejection or missing receipt (%i)', async (status) => {
    const send = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ message: 'private provider error' }, { status }),
    );
    await expect(new EmailService().sendRegistrationOtp(email, '012345'))
      .rejects.toThrow('Unable to send verification email');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not retry or reveal network errors', async () => {
    const send = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('timeout'));
    await expect(new EmailService().sendRegistrationOtp(email, '012345'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(['EMAIL_PROVIDER', 'BREVO_API_KEY', 'BREVO_SENDER_EMAIL'])('rejects invalid %s', (key) => {
    process.env[key] = '';
    expect(() => new EmailService()).toThrow(key);
  });
});
