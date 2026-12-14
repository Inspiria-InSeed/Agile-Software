import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { PolicyGuard } from './auth/policy.guard.js';
import {
  Module,
  DynamicModule,
} from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { TeacherAccountsModule } from './teacher-accounts/teacher-accounts.module';
import {
  RegistrationModule,
} from './auth/registration.module';
import { LoginModule } from './auth/login.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import {
  isRegistrationEnabled,
} from './config/registration-activation.config';
import {
  isLoginEnabled,
} from './config/login-activation.config';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    AuthModule,
    TeacherAccountsModule,
  ],
  controllers: [
    AppController,
  ],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PolicyGuard,
    },
  ],
})
export class AppModule {
  static forRoot(
    env: NodeJS.ProcessEnv = process.env,
  ): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ...(
          isRegistrationEnabled(env)
            ? [RegistrationModule]
            : []
        ),
        ...(
          isLoginEnabled(env)
            ? [LoginModule]
            : []
        ),
      ],
    };
  }
}