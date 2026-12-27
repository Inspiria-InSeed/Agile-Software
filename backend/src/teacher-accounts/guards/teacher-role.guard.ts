/**
 * FILE GUIDE
 * Authorization guard after JWT authentication. Reads the current account status and global
 * role from the database, allowing only active Teachers to access these routes.
 */

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import type { VerifiedAccessIdentity, } from '../../auth/access-token-verification.service';
import {
  GlobalRole,
  UserStatus,
} from '../dto/teacher-account.dto';

@Injectable()
export class TeacherRoleGuard implements CanActivate {

  constructor(private readonly prisma: PrismaService) { }

  // Require a verified user ID, fetch the current role/status, then reject non-Teachers
  // or inactive accounts.
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & {
        user?: VerifiedAccessIdentity;
      }>();
    const identity = request.user;
    if (!identity?.userId) {
      throw new UnauthorizedException('Authentication required');
    }
    const user = await this.prisma.user.findUnique({
      where: {
        id: identity.userId,
      },
      select: {
        globalRole: true,
        status: true,
      },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is not active');
    }
    if (user.globalRole !== GlobalRole.TEACHER) {
      throw new ForbiddenException('Only active teachers can manage user accounts');
    }
    return true;
  }
}
