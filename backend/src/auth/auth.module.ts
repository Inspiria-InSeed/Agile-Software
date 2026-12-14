import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../prisma/prisma.module.js';
import { GoogleAuthService } from './google-auth.service.js';
import { PolicyGuard } from './policy.guard.js';
import { TeamScopeService } from './team-scope.service.js';
import { TokenService } from './token.service.js';
import { AccessTokenVerificationService } from './access-token-verification.service.js';
import { ActiveAccessTokenService } from './active-access-token.service.js';

@Module({
  imports: [JwtModule.register({}), PrismaModule],
  providers: [
    GoogleAuthService,
    TokenService,
    AccessTokenVerificationService,
    ActiveAccessTokenService,
    PolicyGuard,
    TeamScopeService,
  ],
  exports: [
    GoogleAuthService,
    TokenService,
    AccessTokenVerificationService,
    ActiveAccessTokenService,
    PolicyGuard,
    TeamScopeService,
  ],
})
export class AuthModule {}
