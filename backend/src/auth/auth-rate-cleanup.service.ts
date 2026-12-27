/**
 * FILE GUIDE
 * Deletes old authentication rate-limit events in bounded batches. Row locking with SKIP
 * LOCKED avoids waiting on events already locked by another worker.
 */

import { Injectable } from '@nestjs/common';
import { PrismaService, } from '../prisma/prisma.service';
import {
  AUTH_RATE_EVENT_RETENTION_MS,
  AUTH_RATE_CLEANUP_BATCH_SIZE,
} from '../config/auth-rate-limit.config';

@Injectable()
export class AuthRateCleanupService {

  constructor(private readonly prisma: PrismaService) { }

  // Delete one bounded batch of events older than the configured retention period.
  async cleanupExpiredEvents(): Promise<number> {
    const retentionMs = AUTH_RATE_EVENT_RETENTION_MS;
    const batchSize = AUTH_RATE_CLEANUP_BATCH_SIZE;
    return this.prisma.$executeRaw`
      WITH expired_events AS (
        SELECT "id"
        FROM "public"."auth_rate_events"
        WHERE "occurred_at" <=
          clock_timestamp() -
          (
            ${retentionMs}::bigint *
            INTERVAL '1 millisecond'
          )
        ORDER BY "occurred_at", "id"
        LIMIT ${batchSize}::integer
        FOR UPDATE SKIP LOCKED
      )
      DELETE FROM "public"."auth_rate_events"
      WHERE "id" IN (
        SELECT "id"
        FROM expired_events
      )
    `;
  }
}
