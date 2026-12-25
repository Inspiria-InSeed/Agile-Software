/**
 * FILE GUIDE
 * Root NestJS module. Registers the always-available features and conditionally loads
 * registration, login and Teacher account management. A module tells Nest which controllers
 * and services belong together.
 */

import {
  Module,
  DynamicModule,
} from '@nestjs/common';
import { AuthorizationModule } from './auth/authorization.module';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { TeacherAccountsModule, } from './teacher-accounts/teacher-accounts.module';
import { RegistrationModule, } from './auth/registration.module';
import { LoginModule } from './auth/login.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { isRegistrationEnabled, } from './config/registration-activation.config';
import { isLoginEnabled, } from './config/login-activation.config';
import { ProjectsModule } from './projects/projects.module';
import { TeamsModule } from './teams/teams.module';
import { ProjectContentModule } from './project-content/project-content.module';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    AuthModule,
    AuthorizationModule,
  ],
  controllers: [
    AppController,
  ],
  providers: [
    AppService,
  ],
})
export class AppModule {

  // Return a dynamic module whose optional features depend on the environment flags.
  static forRoot(env: NodeJS.ProcessEnv = process.env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ...(isRegistrationEnabled(env)
          ? [RegistrationModule]
          : []),
        ...(isLoginEnabled(env)
          ? [
            LoginModule,
            TeacherAccountsModule,
            ProjectsModule,
            TeamsModule,
            ProjectContentModule,
          ]
          : []),
      ],
    };
  }
}
