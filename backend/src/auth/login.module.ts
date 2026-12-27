/**
 * FILE GUIDE
 * Wires together the JWT/Passport infrastructure, login controller, session and token
 * services, rate limits and cleanup worker. Providers are objects Nest creates and injects
 * into other classes.
 */

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from './auth.module';
import { LoginController } from './login.controller';
import { LoginService } from './login.service';
import { PasswordAuthService } from './password-auth.service';
import { TokenService } from './token.service';
import { SessionService } from './session.service';
import { GoogleLinkService } from './google-link.service';
import { AccessTokenVerificationService, } from './access-token-verification.service';
import { AccessTokenStrategy, } from './access-token.strategy';
import { AuthRateLimitService, } from './auth-rate-limit.service';
import { AuthRateLimitGuard, } from './auth-rate-limit.guard';
import { AuthOriginGuard, } from './auth-origin.guard';
import { AuthRateCleanupService, } from './auth-rate-cleanup.service';
import { AuthRateCleanupWorker, } from './auth-rate-cleanup.worker';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    JwtModule.register({}),
    PassportModule.register({
      defaultStrategy: 'login-access',
    }),
  ],
  controllers: [
    LoginController,
  ],
  providers: [
    LoginService,
    PasswordAuthService,
    TokenService,
    SessionService,
    GoogleLinkService,
    AccessTokenVerificationService,
    AccessTokenStrategy,
    AuthRateLimitService,
    AuthRateLimitGuard,
    AuthOriginGuard,
    AuthRateCleanupService,
    AuthRateCleanupWorker,
  ],
  exports: [
    AccessTokenVerificationService,
    TokenService,
    SessionService,
  ],
})
export class LoginModule {
}
