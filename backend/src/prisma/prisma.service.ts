/**
 * FILE GUIDE
 * Connects the generated Prisma client to PostgreSQL using the DATABASE_URL environment
 * variable and PostgreSQL adapter. Connects on startup and disconnects on shutdown.
 */

import 'dotenv/config';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not set');
    }
    const adapter = new PrismaPg({ connectionString });
    super({ adapter });
  }

  // Connect the Prisma client when Nest initializes the module.
  async onModuleInit() {
    await this.$connect();
    this.logger.log('Connected to database');
  }

  // Disconnect the Prisma client during application shutdown.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
