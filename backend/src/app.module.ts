
import {
  Module,
  DynamicModule,
} from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { RegistrationModule } from './auth/registration.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { isRegistrationEnabled } from './config/registration-activation.config';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    AuthModule,
  ],
  controllers: [
    AppController,
  ],
  providers: [
    AppService,
  ],
})
export class AppModule {
  static forRoot(
    env: NodeJS.ProcessEnv = process.env,
  ): DynamicModule {
    return {
      module: AppModule,
      imports: isRegistrationEnabled(env)
        ? [RegistrationModule]
        : [],
    };
  }
}
