/**
 * FILE GUIDE
 * Google login service that verifies an ID token and delegates session creation. Login
 * requires an existing linked account; this service is not itself public Google
 * registration.
 */

import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import type { GoogleUserIdentity, } from './google-auth.service';
import { SessionService } from './session.service';
import type { CreatedLoginSession, } from './session.service';
import { GoogleIdTokenDto } from './dto/google-id-token.dto';

@Injectable()
export class GoogleLoginService {

  constructor(
    private readonly googleAuthService: GoogleAuthService,
    private readonly sessionService: SessionService
  ) { }

  // Verify the Google ID token and delegate session creation for an existing linked
  // account.
  async login(dto: GoogleIdTokenDto): Promise<CreatedLoginSession> {
    let identity: GoogleUserIdentity;
    try {
      // Verify the token before accessing account data.
      identity =
        await this.googleAuthService.verifyIdToken(dto.idToken);
    }
    catch (error) {
      if (error instanceof UnauthorizedException ||
        error instanceof ForbiddenException) {
        throw new UnauthorizedException('Invalid Google credentials');
      }
      // Unexpected configuration or service
      // failures must not be hidden.
      throw error;
    }
    // Session creation requires an existing account
    // with the same verified Google subject and email.
    return this.sessionService.createGoogleSession(identity);
  }
}
