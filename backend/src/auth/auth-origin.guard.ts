import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  getLoginAllowedOrigins,
} from '../config/login-activation.config';

@Injectable()
export class AuthOriginGuard implements CanActivate {
  private readonly allowedOrigins =
    getLoginAllowedOrigins();

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request>();

    const origin = request.headers.origin;

    if (
      request.headers['sec-fetch-site'] === 'cross-site' ||
      (
        origin !== undefined &&
        !this.allowedOrigins.includes(origin)
      )
    ) {
      throw new ForbiddenException(
        'Unauthorized authentication origin',
      );
    }

    if (!request.is('application/json')) {
      throw new UnsupportedMediaTypeException(
        'Authentication requires application/json',
      );
    }

    return true;
  }
}