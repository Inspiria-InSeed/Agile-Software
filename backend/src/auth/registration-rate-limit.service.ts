
import {
  Injectable,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';

export const EMAIL_SEND_LIMIT = 5;
export const EMAIL_SEND_WINDOW_MS = 3_600_000;
export const EMAIL_SEND_COOLDOWN_MS = 60_000;

@Injectable()
export class RegistrationRateLimitService {
  private readonly secret: Buffer;
  private readonly ipLimit: number;

  constructor(
    private readonly prisma: PrismaService,
  ) {
    const secret =
      process.env.REGISTRATION_RATE_LIMIT_SECRET;

    if (
      !secret ||
      secret.length !== 64 ||
      !/^[a-fA-F0-9]{64}$/.test(secret)
    ) {
      throw new Error(
        'REGISTRATION_RATE_LIMIT_SECRET must contain 64 hexadecimal characters',
      );
    }

    this.secret = Buffer.from(secret, 'hex');

    const limit = Number(
      process.env.REGISTRATION_IP_REQUESTS_PER_MINUTE ?? '30',
    );

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 1000
    ) {
      throw new Error(
        'REGISTRATION_IP_REQUESTS_PER_MINUTE must be an integer between 1 and 1000',
      );
    }

    this.ipLimit = limit;
  }

  private makeKey(
    scope: string,
    value: string,
  ): string {
    return createHmac('sha256', this.secret)
      .update(JSON.stringify([scope, value]))
      .digest('hex');
  }

  private async lockKey(
    tx: Prisma.TransactionClient,
    keyHash: string,
  ): Promise<void> {
    await tx.$queryRaw`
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
  }

  async now(
    tx: Prisma.TransactionClient,
  ): Promise<Date> {
    const rows = await tx.$queryRaw<
      { now: Date }[]
    >`
      SELECT clock_timestamp() AS "now"
    `;

    return rows[0].now;
  }

  async lockEmail(
    tx: Prisma.TransactionClient,
    email: string,
  ): Promise<string> {
    const keyHash = this.makeKey(
      'registration-email:v1',
      email.trim().toLowerCase(),
    );

    await this.lockKey(tx, keyHash);

    return keyHash;
  }

  private async readWindow(
    tx: Prisma.TransactionClient,
    keyHash: string,
    issuedAt: Date,
    windowMs: number,
    limit: number,
  ) {
    const cutoff = new Date(
      issuedAt.getTime() - windowMs,
    );

    await tx.registrationRateEvent.deleteMany({
      where: {
        keyHash,
        occurredAt: {
          lte: cutoff,
        },
      },
    });

    return tx.registrationRateEvent.findMany({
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
        occurredAt: true,
      },
    });
  }

  async reserveEmail(
    tx: Prisma.TransactionClient,
    keyHash: string,
    issuedAt: Date,
  ) {
    // Caller must hold the email transaction lock.
    const events = await this.readWindow(
      tx,
      keyHash,
      issuedAt,
      EMAIL_SEND_WINDOW_MS,
      EMAIL_SEND_LIMIT,
    );

    if (events.length >= EMAIL_SEND_LIMIT) {
      throw new HttpException(
        'Verification email send limit reached',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const lastEvent =
      events[events.length - 1];

    if (
      lastEvent &&
      issuedAt.getTime() -
        lastEvent.occurredAt.getTime() <
        EMAIL_SEND_COOLDOWN_MS
    ) {
      throw new HttpException(
        'Please wait before requesting another verification code',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await tx.registrationRateEvent.create({
      data: {
        keyHash,
        occurredAt: issuedAt,
      },
      select: {
        id: true,
      },
    });

    return {
      sendCount: events.length + 1,
      windowStartedAt:
        events[0]?.occurredAt ?? issuedAt,
    };
  }

  async reserveIp(ip: string): Promise<void> {
    const keyHash = this.makeKey(
      'registration-ip:v1',
      ip,
    );

    await this.prisma.$transaction(
      async (tx) => {
        await this.lockKey(tx, keyHash);

        const issuedAt = await this.now(tx);

        const events = await this.readWindow(
          tx,
          keyHash,
          issuedAt,
          60_000,
          this.ipLimit,
        );

        if (events.length >= this.ipLimit) {
          throw new HttpException(
            'Too many registration requests',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        await tx.registrationRateEvent.create({
          data: {
            keyHash,
            occurredAt: issuedAt,
          },
          select: {
            id: true,
          },
        });
      },
      {
        maxWait: 10000,
        timeout: 10000,
      },
    );
  }
}
