import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { getEmailConfig } from '../config/email.config';
import { createBrevoTransport } from './brevo';

function createTransport() {
  const provider = process.env.EMAIL_PROVIDER ?? 'smtp';
  if (provider === 'brevo') return createBrevoTransport(process.env);
  if (provider !== 'smtp') throw new Error('Unknown EMAIL_PROVIDER');

  const config = getEmailConfig();
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    tls: {
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });

  return {
    async verify() {
      await transporter.verify();
    },
    async send(to: string, subject: string, text: string) {
      const result = await transporter.sendMail({ from: config.from, to, subject, text });
      if (result.accepted.length !== 1 || result.rejected.length > 0) {
        throw new Error('Recipient was not accepted');
      }
    },
  };
}

@Injectable()
export class EmailService {
  private readonly transport = createTransport();

  async verifyConnection(): Promise<void> {
    try {
      await this.transport.verify();
    } catch {
      throw new ServiceUnavailableException('Email service connection failed');
    }
  }

  async sendRegistrationOtp(email: string, otp: string): Promise<void> {
    try {
      await this.transport.send(email, 'iNSEED Agile - Email Verification', [
        'Welcome to iNSEED Agile.',
        '',
        `Your email verification code is: ${otp}`,
        '',
        'This code expires in 10 minutes.',
        'Do not share this code with anyone.',
        '',
        'If you did not request registration, ignore this email.',
        '',
        'iNSEED Agile Team',
      ].join('\n'));
    } catch {
      throw new ServiceUnavailableException('Unable to send verification email');
    }
  }
}
