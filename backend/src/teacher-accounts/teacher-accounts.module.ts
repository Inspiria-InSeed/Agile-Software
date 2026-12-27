/**
 * FILE GUIDE
 * Registers the Teacher controller, role guard and account service with Prisma access.
 */

import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TeacherAccountsController } from './teacher-accounts.controller';
import { TeacherRoleGuard } from './guards/teacher-role.guard';
import { TeacherAccountsService } from './teacher-accounts.service';

@Module({
  imports: [PrismaModule],
  controllers: [TeacherAccountsController],
  providers: [TeacherAccountsService, TeacherRoleGuard],
  exports: [TeacherAccountsService],
})
export class TeacherAccountsModule {
}
