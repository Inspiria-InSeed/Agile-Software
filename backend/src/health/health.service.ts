/**
 * FILE GUIDE
 * Checks whether the backend can query PostgreSQL. Returns a readiness result rather than
 * exposing connection credentials.
 */

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {

  constructor(private readonly prisma: PrismaService) { }

  // Execute the database readiness probe and return its result.
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        checks: {
          service: 'up',
          database: 'up',
        },
      };
    }
    catch {
      return {
        status: 'error',
        checks: {
          service: 'up',
          database: 'down',
        },
      };
    }
  }
}
