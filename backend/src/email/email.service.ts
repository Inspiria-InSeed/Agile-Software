/**
 * FILE GUIDE
 * Creates the SMTP mail transport, verifies its connection and sends registration OTP
 * email. The registration services decide when a code may be sent.
 */

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { getEmailConfig } from '../config/email.config';

@Injectable()
export class EmailService {
  private readonly config = getEmailConfig();
  private readonly transporter = nodemailer.createTransport({
    host: this.config.host,
    port: this.config.port,
    secure: this.config.secure,
    requireTLS: !this.config.secure,
    auth: {
      user: this.config.user,
      pass: this.config.pass,
    },
    tls: {
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });

  // Check the SMTP transport connection.
  async verifyConnection(): Promise<void> {
    try {
      await this.transporter.verify();
    }
    catch {
      throw new ServiceUnavailableException('Email service connection failed');
    }
  }

  // Send the supplied verification code through the configured email transport.
  async sendRegistrationOtp(email: string, otp: string): Promise<void> {
    try {
      const result = await this.transporter.sendMail({
        from: this.config.from,
        to: email,
        subject: 'iNSEED Agile - Email Verification',
        text: [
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
        ].join('\n'),
      });
      if (result.accepted.length !== 1 || result.rejected.length > 0) {
        throw new Error('Recipient was not accepted');
      }
    }
    catch {
      throw new ServiceUnavailableException('Unable to send verification email');
    }
  }
}
