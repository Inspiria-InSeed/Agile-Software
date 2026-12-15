/**
 * FILE GUIDE
 * Provides and exports Google token verification so other authentication modules can use
 * the same service.
 */

import { Module } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';

@Module({
  providers: [
    GoogleAuthService,
  ],
  exports: [
    GoogleAuthService,
  ],
})
export class AuthModule {
}
