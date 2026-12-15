/**
 * FILE GUIDE
 * Database-backed authentication attempt limits for IP addresses, password login, Google
 * login and linking. HMAC-derived keys avoid storing raw identifying values in the
 * rate-event table.
 */

import {
  Injectable,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { getAuthRateLimitConfig, } from '../config/auth-rate-limit.config';

type AuthRateScope = 'auth-ip:v1' | 'auth-password-email:v1' | 'auth-google-subject:v1' | 'auth-google-link-user:v1';

@Injectable()
export class AuthRateLimitService {
  private readonly config = getAuthRateLimitConfig();

  constructor(private readonly prisma: PrismaService) { }

  // Reserve one IP-scoped authentication attempt.
  async reserveIp(ip: string): Promise<void> {
    await this.reserve('auth-ip:v1', ip.trim().toLowerCase(), this.config.ipLimit, this.config.ipWindowMs);
  }

  // Apply the password-login limit to the normalized account identifier.
  async reservePasswordLogin(email: string): Promise<void> {
    await this.reserve('auth-password-email:v1', email.trim().toLowerCase(), this.config.passwordLoginLimit, this.config.passwordLoginWindowMs);
  }

  // Limit Google login attempts for the verified Google subject.
  async reserveGoogleLogin(googleSubject: string): Promise<void> {
    // Google subjects are case-sensitive identifiers.
    await this.reserve('auth-google-subject:v1', googleSubject, this.config.googleLoginLimit, this.config.googleLoginWindowMs);
  }

  // Limit link attempts for the authenticated user.
  async reserveGoogleLink(userId: string): Promise<void> {
    await this.reserve('auth-google-link-user:v1', userId.toLowerCase(), this.config.googleLinkLimit, this.config.googleLinkWindowMs);
  }

  // Derive a keyed identifier from the limit category and value.
  private makeKey(scope: AuthRateScope, value: string): string {
    if (!value) {
      throw new ServiceUnavailableException('Unable to validate authentication rate limit');
    }
    return createHmac('sha256', this.config.secret)
      .update(JSON.stringify([scope, value]), 'utf8')
      .digest('hex');
  }

  // Serialize competing reservations for the same key with a transaction advisory lock.
  private async lockKey(tx: Prisma.TransactionClient, keyHash: string): Promise<void> {
    const rows = await tx.$queryRaw<{
      locked: number;
    }[]> `
      WITH rate_lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(
            ${keyHash}::text,
            0::bigint
          )
        )
      )
      SELECT 1 AS locked
      FROM rate_lock
    `;
    if (rows.length !== 1 ||
      rows[0].locked !== 1) {
      throw new ServiceUnavailableException('Unable to validate authentication rate limit');
    }
  }

  // Read the database clock for rate-limit calculations.
  private async getDatabaseTime(tx: Prisma.TransactionClient): Promise<Date> {
    const rows = await tx.$queryRaw<{
      now: Date;
    }[]> `
      SELECT clock_timestamp() AS "now"
    `;
    const now = rows[0]?.now;
    if (!(now instanceof Date) ||
      !Number.isFinite(now.getTime())) {
      throw new ServiceUnavailableException('Unable to validate authentication rate limit');
    }
    return now;
  }

  // Check the number of recent events and reserve an attempt inside a transaction.
  private async reserve(
    scope: AuthRateScope,
    value: string,
    limit: number,
    windowMs: number
  ): Promise<void> {
    const keyHash = this.makeKey(scope, value);
    await this.prisma.$transaction(async (tx) => {
      // Serialize attempts for the same identifier.
      await this.lockKey(tx, keyHash);
      // Read the database clock after obtaining
      // the transaction lock.
      const now = await this.getDatabaseTime(tx);
      const cutoff = new Date(now.getTime() - windowMs);
      const events = await tx.authRateEvent.findMany({
        where: {
          keyHash,
          occurredAt: {
            gt: cutoff,
          },
        },
        orderBy: {
          occurredAt: 'asc',
        },
        take: limit,
        select: {
          id: true,
        },
      });
      if (events.length >= limit) {
        throw new HttpException('Too many authentication requests', HttpStatus.TOO_MANY_REQUESTS);
      }
      // Reserve the attempt before authentication.
      // The reservation survives authentication failure.
      await tx.authRateEvent.create({
        data: {
          keyHash,
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    }, {
      isolationLevel: 'ReadCommitted',
      maxWait: 10000,
      timeout: 10000,
    });
  }
}
