/**
 * FILE GUIDE
 * One-time Teacher provisioning. Hashes the password, takes a transaction-scoped advisory
 * lock, refuses an existing Teacher and creates the initial ACTIVE Teacher.
 */

import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import type { PrismaService } from '../prisma/prisma.service';

interface BootstrapTeacherInput {
  name: string;
  email: string;
  password: string;
}

@Injectable()
export class TeacherBootstrapService {

  constructor(private readonly prisma: PrismaService) { }

  // Hash the supplied password and serialize the initial-account creation to prevent
  // duplicate bootstrap Teachers.
  async bootstrap(input: BootstrapTeacherInput): Promise<void> {
    // Hash the password using Argon2id.
    const passwordHash = await argon2.hash(input.password);
    await this.prisma.$transaction(
      async (tx) => {
        // Prevent simultaneous bootstrap executions.
        await tx.$queryRaw`
  WITH advisory_lock AS MATERIALIZED (
    SELECT pg_advisory_xact_lock(20261201, 11011)
  )
  SELECT 1 AS locked
  FROM advisory_lock
`;

        // Refuse if a Teacher already exists.
        const existingTeacher = await tx.user.findFirst({
          where: { globalRole: 'TEACHER' },
        });

        if (existingTeacher) {
          throw new Error('An initial Teacher already exists');
        }

        // Normalize the email address.
        const email = input.email.trim().toLowerCase();

        // Create the initial Teacher.
        await tx.user.create({
          data: {
            name: input.name,
            email,
            passwordHash,
            globalRole: 'TEACHER',
            status: 'ACTIVE',
          },
        });
      },
      {
        maxWait: 10_000,
        timeout: 10_000,
      },
    );
  }
}
