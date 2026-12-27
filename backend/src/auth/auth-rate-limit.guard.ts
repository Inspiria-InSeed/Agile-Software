/**
 * FILE GUIDE
 * Extracts and normalizes the actual socket IP address, then asks the rate-limit service to
 * reserve an attempt. It does not trust client-supplied forwarding headers.
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { isIP } from 'node:net';
import { AuthRateLimitService, } from './auth-rate-limit.service';

@Injectable()
export class AuthRateLimitGuard implements CanActivate {

  constructor(private readonly rateLimit: AuthRateLimitService) { }

  // Normalize the connection IP and consume one IP rate-limit slot before allowing the
  // route.
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request>();
    // Express trusts no forwarding headers by default. Only a configured exact proxy
    // IP can affect request.ip in a public demo.
    let ip = request.ip ?? request.socket.remoteAddress;
    if (ip?.toLowerCase().startsWith('::ffff:') &&
      isIP(ip.slice(7)) === 4) {
      ip = ip.slice(7);
    }
    if (!ip || !isIP(ip)) {
      throw new ServiceUnavailableException('Unable to validate request origin');
    }
    // Canonicalize IPv6 addresses.
    if (isIP(ip) === 6) {
      ip = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
      // Normalize hexadecimal IPv4-mapped IPv6.
      const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/
        .exec(ip);
      if (mapped) {
        const high = parseInt(mapped[1], 16);
        const low = parseInt(mapped[2], 16);
        ip = [
          high >> 8,
          high & 255,
          low >> 8,
          low & 255,
        ].join('.');
      }
    }
    // Never parse or trust a client-provided forwarding header directly.
    await this.rateLimit.reserveIp(ip.toLowerCase());
    return true;
  }
}
