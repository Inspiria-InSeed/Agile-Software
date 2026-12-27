import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from '../prisma/prisma.module';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PolicyGuard } from './policy.guard';
import { TeamScopeService } from './team-scope.service';

// Shared T015 authorization provider for current and future MVP modules.
@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    TeamScopeService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PolicyGuard },
  ],
  exports: [TeamScopeService],
})
export class AuthorizationModule {}
