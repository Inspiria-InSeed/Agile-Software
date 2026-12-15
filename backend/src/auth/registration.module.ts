/**
 * FILE GUIDE
 * Wires registration controllers, services, email delivery, rate limiting and database
 * dependencies together.
 */

import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { EmailModule } from '../email/email.module';
import { RegistrationController } from './registration.controller';
import { RegistrationService } from './registration.service';
import { RegistrationSecurityService } from './registration-security.service';
import { RegistrationResendService } from './registration-resend.service';
import { RegistrationRateLimitService } from './registration-rate-limit.service';
import { RegistrationRateLimitGuard } from './registration-rate-limit.guard';

@Module({
  imports: [
    PrismaModule,
    EmailModule,
  ],
  controllers: [
    RegistrationController,
  ],
  providers: [
    RegistrationService,
    RegistrationSecurityService,
    RegistrationResendService,
    RegistrationRateLimitService,
    RegistrationRateLimitGuard,
  ],
  exports: [
    RegistrationService,
  ],
})
export class RegistrationModule {
}
