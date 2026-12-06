import { ServiceUnavailableException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { EmailService } from './email.service';

describe('EmailService', () => {
  const originalEnv = process.env;

  const verifyMock = jest.fn();
  const sendMailMock = jest.fn();

  let service: EmailService;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'developer@gmail.com',
      SMTP_PASS: 'synthetic-test-password',
      SMTP_FROM: 'iNSEED Agile <developer@gmail.com>',
    };

    verifyMock.mockReset();
    sendMailMock.mockReset();

    verifyMock.mockResolvedValue(true);

    sendMailMock.mockResolvedValue({
      accepted: ['student@inspiria.edu.in'],
      rejected: [],
    });

    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
      verify: verifyMock,
      sendMail: sendMailMock,
    } as unknown as ReturnType<typeof nodemailer.createTransport>);

    service = new EmailService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = originalEnv;
  });

  it('should configure secure SMTP transport', () => {
    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      requireTLS: false,
      auth: {
        user: 'developer@gmail.com',
        pass: 'synthetic-test-password',
      },
      tls: {
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 30000,
    });
  });

  it('should require STARTTLS on port 587', () => {
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';

    new EmailService();

    expect(nodemailer.createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        port: 587,
        secure: false,
        requireTLS: true,
      }),
    );
  });

  it('should verify the SMTP connection successfully', async () => {
    await expect(service.verifyConnection()).resolves.toBeUndefined();

    expect(verifyMock).toHaveBeenCalledTimes(1);
  });

  it('should handle SMTP connection failure securely', async () => {
    verifyMock.mockRejectedValue(
      new Error('Internal SMTP authentication error'),
    );

    await expect(service.verifyConnection()).rejects.toThrow(
      'Email service connection failed',
    );
  });

  it('should send a registration OTP email', async () => {
    await expect(
      service.sendRegistrationOtp(
        'student@inspiria.edu.in',
        '123456',
      ),
    ).resolves.toBeUndefined();

    expect(sendMailMock).toHaveBeenCalledWith({
      from: 'iNSEED Agile <developer@gmail.com>',
      to: 'student@inspiria.edu.in',
      subject: 'iNSEED Agile - Email Verification',
      text: expect.stringContaining('123456'),
    });
  });

  it('should mention OTP expiration in the email', async () => {
    await service.sendRegistrationOtp(
      'student@inspiria.edu.in',
      '123456',
    );

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('expires in 10 minutes'),
      }),
    );
  });

  it('should handle email delivery failure', async () => {
    sendMailMock.mockRejectedValue(
      new Error('Internal SMTP delivery error'),
    );

    await expect(
      service.sendRegistrationOtp(
        'student@inspiria.edu.in',
        '123456',
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('should reject an unaccepted recipient', async () => {
    sendMailMock.mockResolvedValue({
      accepted: [],
      rejected: ['student@inspiria.edu.in'],
    });

    await expect(
      service.sendRegistrationOtp(
        'student@inspiria.edu.in',
        '123456',
      ),
    ).rejects.toThrow('Unable to send verification email');
  });

  it('should reject multiple accepted recipients', async () => {
    sendMailMock.mockResolvedValue({
      accepted: [
        'student@inspiria.edu.in',
        'other@inspiria.edu.in',
      ],
      rejected: [],
    });

    await expect(
      service.sendRegistrationOtp(
        'student@inspiria.edu.in',
        '123456',
      ),
    ).rejects.toThrow('Unable to send verification email');
  });

  it('should hide internal SMTP error details', async () => {
    sendMailMock.mockRejectedValue(
      new Error('Sensitive internal provider details'),
    );

    await expect(
      service.sendRegistrationOtp(
        'student@inspiria.edu.in',
        '123456',
      ),
    ).rejects.toThrow('Unable to send verification email');
  });
});