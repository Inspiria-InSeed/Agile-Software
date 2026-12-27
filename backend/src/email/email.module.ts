/**
 * FILE GUIDE
 * Makes EmailService available to importing modules through Nest dependency injection.
 */

import { Module } from '@nestjs/common';
import { EmailService } from './email.service';

@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {
}
