
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { EmailModule } from '../email/email.module';
import { RegistrationController } from './registration.controller';
import { RegistrationService } from './registration.service';
import { RegistrationSecurityService } from './registration-security.service';
import { RegistrationResendService } from './registration-resend.service';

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
  ],
  exports: [
    RegistrationService,
  ],
})
export class RegistrationModule {}
