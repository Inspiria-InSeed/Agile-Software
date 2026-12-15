/**
 * FILE GUIDE
 * Coordinates authentication: reserve attempts, verify credentials and create sessions.
 * Delegates token rotation, logout and linking to specialist services.
 */

import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { AuthRateLimitService, } from './auth-rate-limit.service';
import { PasswordAuthService, } from './password-auth.service';
import { SessionService, } from './session.service';
import type { CreatedLoginSession, } from './session.service';
import { GoogleAuthService, } from './google-auth.service';
import type { GoogleUserIdentity, } from './google-auth.service';
import { GoogleLinkService, } from './google-link.service';
import type { GoogleLinkResponse, } from './google-link.service';
import { AccessTokenVerificationService, } from './access-token-verification.service';
import { LoginDto } from './dto/login.dto';
import { GoogleIdTokenDto, } from './dto/google-id-token.dto';

@Injectable()
export class LoginService {

  constructor(
    private readonly rateLimit: AuthRateLimitService,
    private readonly passwordAuth: PasswordAuthService,
    private readonly sessions: SessionService,
    private readonly googleAuth: GoogleAuthService,
    private readonly googleLink: GoogleLinkService,
    private readonly accessVerification: AccessTokenVerificationService
  ) { }

  // Count the attempt, validate the password and create a persisted session.
  async loginWithPassword(dto: LoginDto): Promise<CreatedLoginSession> {
    // Count the attempt before password verification.
    await this.rateLimit.reservePasswordLogin(dto.email);
    const identity = await this.passwordAuth.authenticate(dto);
    return this.sessions.createPasswordSession(identity);
  }

  // Verify Google identity before using its subject for rate limiting or database session
  // creation.
  async loginWithGoogle(dto: GoogleIdTokenDto): Promise<CreatedLoginSession> {
    let identity: GoogleUserIdentity;
    try {
      identity =
        await this.googleAuth.verifyIdToken(dto.idToken);
    }
    catch (error) {
      if (error instanceof UnauthorizedException ||
        error instanceof ForbiddenException) {
        throw new UnauthorizedException('Invalid Google credentials');
      }
      throw error;
    }
    // Never use an unverified Google subject
    // as the account rate-limit identifier.
    if (!identity.googleSubject ||
      !identity.email ||
      identity.googleSubject.includes('\u0000') ||
      identity.email.includes('\u0000') ||
      /[\uD800-\uDFFF]/u.test(identity.googleSubject) ||
      /[\uD800-\uDFFF]/u.test(identity.email)) {
      throw new UnauthorizedException('Invalid Google credentials');
    }
    await this.rateLimit.reserveGoogleLogin(identity.googleSubject);
    return this.sessions.createGoogleSession(identity);
  }

  // Verify the access token, reserve a link attempt and delegate linking.
  async linkGoogleAccount(authorization: string | undefined, dto: GoogleIdTokenDto): Promise<GoogleLinkResponse> {
    const identity = await this.accessVerification
      .verifyAuthorization(authorization);
    await this.rateLimit.reserveGoogleLink(identity.userId);
    // The linking service independently revalidates
    // the access token and database session.
    return this.googleLink.link(authorization, dto);
  }
  // T014: rotate the refresh token.

  // Delegate refresh-token rotation to SessionService.
  async refresh(refreshToken: string | undefined): Promise<CreatedLoginSession> {
    return this.sessions.refreshSession(refreshToken);
  }
  // T014: end the session that owns this refresh token.

  // Delegate current-session revocation.
  async logout(refreshToken: string | undefined): Promise<void> {
    await this.sessions.revokeSession(refreshToken);
  }
  // T014: end every session of this user (logout of all devices).

  // Delegate revocation of every session owned by this user.
  async logoutAll(userId: string): Promise<void> {
    await this.sessions.revokeAllSessions(userId);
  }
}
