import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TeacherRoleGuard } from './guards/teacher-role.guard.js';
import { TeacherAccountsController } from './teacher-accounts.controller.js';
import { TeacherAccountsService } from './teacher-accounts.service.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [TeacherAccountsController],
  providers: [TeacherAccountsService, TeacherRoleGuard],
  exports: [TeacherAccountsService, TeacherRoleGuard],
})
export class TeacherAccountsModule {}
