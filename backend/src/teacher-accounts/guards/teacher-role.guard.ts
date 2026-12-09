import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { GlobalRole, UserStatus } from '../dto/teacher-account.dto';

export interface AuthenticatedUser {
  id: string;
  email: string;
  globalRole: string;
  status: string;
}

@Injectable()
export class TeacherRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();

    const user = request.user;

    if (!user?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is not active');
    }

    if (user.globalRole !== GlobalRole.TEACHER) {
      throw new ForbiddenException(
        'Only active teachers can manage user accounts',
      );
    }

    return true;
  }
}