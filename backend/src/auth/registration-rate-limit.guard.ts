/**
 * FILE GUIDE
 * Reserves an IP-based registration attempt before processing requests. This is separate
 * from email-specific OTP send limits.
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { isIP } from 'node:net';
import { RegistrationRateLimitService, } from './registration-rate-limit.service';

@Injectable()
export class RegistrationRateLimitGuard implements CanActivate {

  constructor(private readonly rateLimit: RegistrationRateLimitService) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request>();
    // Express trusts no forwarding headers by default. Only a configured exact proxy
    // IP can affect request.ip in a public demo.
    let ip = request.ip ?? request.socket.remoteAddress;
    if (ip?.startsWith('::ffff:') &&
      isIP(ip.slice(7)) === 4) {
      ip = ip.slice(7);
    }
    if (!ip || !isIP(ip)) {
      throw new ServiceUnavailableException('Unable to validate request origin');
    }
    await this.rateLimit.reserveIp(ip.toLowerCase());
    return true;
  }
}
