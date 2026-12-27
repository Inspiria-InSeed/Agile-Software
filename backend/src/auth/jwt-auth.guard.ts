import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AccessTokenStrategy } from './access-token.strategy';
import { PUBLIC_ROUTE } from './public.decorator';
import { LOGIN_ENTRY } from './login-entry.decorator';
import { AuthRateLimitGuard } from './auth-rate-limit.guard';
import { AuthOriginGuard } from './auth-origin.guard';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly moduleRef: ModuleRef,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(LOGIN_ENTRY, targets)) {
      // Preserve the previous order: rate limit, origin/media type,
      // then (for protected login routes) access-token verification.
      const rateLimit = this.moduleRef.get(AuthRateLimitGuard, { strict: false });
      const origin = this.moduleRef.get(AuthOriginGuard, { strict: false });
      if (!await rateLimit.canActivate(context) || !origin.canActivate(context)) {
        return false;
      }
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets);

    if (isPublic) {
      return true;
    }

    // LoginModule is feature-gated. If it is disabled, authentication
    // must fail closed rather than exposing a protected route.
    let strategy: AccessTokenStrategy;
    try {
      strategy = this.moduleRef.get(AccessTokenStrategy, { strict: false });
    } catch {
      throw new UnauthorizedException('Authentication is not available');
    }

    const request = context.switchToHttp().getRequest<Request>();

    // Reuse the existing signature, claims, expiry, active session and
    // active account checks. Never trust an identity supplied by the caller.
    request.user = await strategy.validate(request);
    return true;
  }
}
