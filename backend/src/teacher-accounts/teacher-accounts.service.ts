/**
 * FILE GUIDE
 * Implements listing, search, account creation and status/role changes. Uses a restricted
 * field selection, transactions, audit records and self-protection checks. Status changes
 * away from ACTIVE revoke sessions.
 */

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import {
  CreateAccountDto,
  GlobalRole,
  ListAccountsQueryDto,
  UpdateAccountRoleDto,
  UpdateAccountStatusDto,
  UserStatus,
} from './dto/teacher-account.dto';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  globalRole: true,
  status: true,
  googleSubject: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type SafeUser = Prisma.UserGetPayload<{
  select: typeof SAFE_USER_SELECT;
}>;

@Injectable()
export class TeacherAccountsService {

  constructor(private readonly prisma: PrismaService) { }

  // Build the database filter, calculate the page offset and return a page of safe
  // account fields plus the total count.
  async listAccounts(query: ListAccountsQueryDto): Promise<{
    items: SafeUser[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: Prisma.UserWhereInput = {};
    if (query.role) {
      where.globalRole = query.role;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.search) {
      where.OR = [
        { email: { contains: query.search, mode: 'insensitive' } },
        { name: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: SAFE_USER_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  // Find a single account by UUID or return a 404 error.
  async getAccountById(userId: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
    if (!user) {
      throw new NotFoundException('User account not found');
    }
    return user;
  }

  // Normalize the email, hash a supplied password, reject duplicates, create the account
  // and write the audit event in one transaction.
  async createAccount(
    actorId: string,
    dto: CreateAccountDto,
    hashPassword?: (plain: string) => Promise<string>
  ): Promise<SafeUser> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    if (dto.password && !hashPassword) {
      throw new BadRequestException('Password hashing is not configured');
    }
    const passwordHash = dto.password && hashPassword ? await hashPassword(dto.password) : null;
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('An account with this email already exists');
      }
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: dto.name.trim(),
          passwordHash,
          globalRole: dto.globalRole ?? GlobalRole.STUDENT,
          status: dto.status ?? UserStatus.ACTIVE,
        },
        select: SAFE_USER_SELECT,
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'USER_ACCOUNT_CREATED',
          targetType: 'USER',
          targetId: created.id,
          metadata: {
            email: created.email,
            globalRole: created.globalRole,
            status: created.status,
            hasPassword: Boolean(passwordHash),
          },
        },
      });
      return created;
    }, {
      isolationLevel: 'ReadCommitted',
      maxWait: 10000,
      timeout: 10000,
    });
  }

  // Reject self-deactivation, lock the target, protect the last active Teacher, change
  // status, revoke sessions if needed and write an audit event.
  async updateAccountStatus(actorId: string, targetUserId: string, dto: UpdateAccountStatusDto): Promise<SafeUser> {
    if (actorId === targetUserId && dto.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('You cannot suspend or deactivate your own account');
    }
    return this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<{
        id: string;
        global_role: string;
        status: string;
      }[]> `
          SELECT id, global_role, status
          FROM users
          WHERE id = ${targetUserId}::uuid
          FOR UPDATE
        `;
      const target = lockedRows[0];
      if (!target) {
        throw new NotFoundException('User account not found');
      }
      if (target.status === dto.status) {
        return this.getAccountInTx(tx, targetUserId);
      }
      // A suspended leader cannot perform their assigned duties. Require a
      // replacement (or removal from the team) before suspending the account.
      if (dto.status !== UserStatus.ACTIVE && await tx.team.findFirst({
        where: { leaderId: targetUserId }, select: { id: true },
      })) {
        throw new ConflictException('Appoint a replacement team leader or remove the leader from the team first');
      }
      // Prevent removing the last active teacher in the system.
      if (target.global_role === GlobalRole.TEACHER &&
        target.status === UserStatus.ACTIVE &&
        dto.status !== UserStatus.ACTIVE) {
        await this.ensureAnotherActiveTeacherExists(tx, targetUserId);
      }
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { status: dto.status },
        select: SAFE_USER_SELECT,
      });
      // Revoke all active refresh sessions when an account leaves ACTIVE status.
      if (dto.status !== UserStatus.ACTIVE) {
        await tx.authSession.updateMany({
          where: {
            userId: targetUserId,
            revokedAt: null,
          },
          data: {
            revokedAt: new Date(),
          },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'USER_STATUS_UPDATED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: {
            previousStatus: target.status,
            newStatus: dto.status,
            reason: dto.reason ?? null,
          },
        },
      });
      return updated;
    }, {
      isolationLevel: 'ReadCommitted',
      maxWait: 10000,
      timeout: 10000,
    });
  }

  // Reject self-demotion, lock the target, protect the last active Teacher and record the
  // role change and audit event.
  async updateAccountRole(actorId: string, targetUserId: string, dto: UpdateAccountRoleDto): Promise<SafeUser> {
    if (actorId === targetUserId && dto.globalRole !== GlobalRole.TEACHER) {
      throw new ForbiddenException('You cannot demote your own teacher role');
    }
    return this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<{
        id: string;
        global_role: string;
        status: string;
      }[]> `
          SELECT id, global_role, status
          FROM users
          WHERE id = ${targetUserId}::uuid
          FOR UPDATE
        `;
      const target = lockedRows[0];
      if (!target) {
        throw new NotFoundException('User account not found');
      }
      if (target.global_role === dto.globalRole) {
        return this.getAccountInTx(tx, targetUserId);
      }
      // Only students may belong to teams. The target user is locked, as in
      // the membership service, so promotion cannot race with a new membership.
      if (dto.globalRole === GlobalRole.TEACHER && await tx.teamMembership.findUnique({
        where: { userId: targetUserId }, select: { id: true },
      })) {
        throw new ConflictException('Remove this student from their team before promoting them to teacher');
      }
      // Prevent demoting the last active teacher in the system.
      if (target.global_role === GlobalRole.TEACHER &&
        target.status === UserStatus.ACTIVE &&
        dto.globalRole !== GlobalRole.TEACHER) {
        await this.ensureAnotherActiveTeacherExists(tx, targetUserId);
      }
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { globalRole: dto.globalRole },
        select: SAFE_USER_SELECT,
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'USER_ROLE_UPDATED',
          targetType: 'USER',
          targetId: targetUserId,
          metadata: {
            previousRole: target.global_role,
            newRole: dto.globalRole,
            reason: dto.reason ?? null,
          },
        },
      });
      return updated;
    }, {
      isolationLevel: 'ReadCommitted',
      maxWait: 10000,
      timeout: 10000,
    });
  }

  // Require and lock another active Teacher row before removing the target from active
  // Teacher access.
  private async ensureAnotherActiveTeacherExists(tx: Prisma.TransactionClient, excludedUserId: string): Promise<void> {
    const otherTeachers = await tx.$queryRaw<{
      id: string;
    }[]> `
      SELECT id
      FROM users
      WHERE global_role = ${GlobalRole.TEACHER}
        AND status = ${UserStatus.ACTIVE}
        AND id <> ${excludedUserId}::uuid
      LIMIT 1
      FOR UPDATE
    `;
    if (otherTeachers.length === 0) {
      throw new ConflictException('Cannot remove or deactivate the last active teacher account');
    }
  }

  // Read safe account fields using the existing transaction client.
  private async getAccountInTx(tx: Prisma.TransactionClient, userId: string): Promise<SafeUser> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
    if (!user) {
      throw new NotFoundException('User account not found');
    }
    return user;
  }
}
