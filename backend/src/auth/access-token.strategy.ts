import {
  Injectable,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import {
  ExtractJwt,
  Strategy,
} from 'passport-jwt';
import type { Request } from 'express';
import { getAuthConfig } from '../config/auth.config';
import {
  ActiveAccessTokenService,
} from './active-access-token.service';
import type {
  AuthenticatedAccessIdentity,
} from './active-access-token.service';

@Injectable()
export class AccessTokenStrategy extends PassportStrategy(
  Strategy,
  'login-access',
) {
  constructor(
    private readonly activeTokens:
      ActiveAccessTokenService,
  ) {
    const config = getAuthConfig();

    super({
      jwtFromRequest:
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.jwtSecret,
      algorithms: [config.jwtAlgorithm],
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
      ignoreExpiration: false,
      passReqToCallback: true,
    });
  }

  async validate(
    request: Request,
  ): Promise<AuthenticatedAccessIdentity> {
    return this.activeTokens.verifyAuthorization(
      request.headers.authorization,
    );
  }
}