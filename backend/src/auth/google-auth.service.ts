/**
 * FILE GUIDE
 * Verifies Google ID tokens with the configured OAuth client and checks the allowed
 * identity/domain rules. The stable Google subject identifies the Google account.
 */

import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { getGoogleAuthConfig } from '../config/google-auth.config';

export interface GoogleUserIdentity {
  googleSubject: string;
  email: string;
  name: string;
}

@Injectable()
export class GoogleAuthService {
  private readonly client = new OAuth2Client();

  // Verify the Google token and extract a permitted, verified Google identity.
  async verifyIdToken(idToken: string): Promise<GoogleUserIdentity> {
    const config = getGoogleAuthConfig();
    const ticket = await this.client
      .verifyIdToken({
        idToken,
        audience: config.clientId,
      })
      .catch(() => {
        throw new UnauthorizedException('Invalid or expired Google ID token');
      });
    const payload = ticket.getPayload();
    if (!payload ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true) {
      throw new UnauthorizedException('Google account identity could not be verified');
    }
    const email = payload.email.trim().toLowerCase();
    const name = payload.name?.trim();
    const hostedDomain = payload.hd?.toLowerCase();
    const isInstitutionalAccount = email.endsWith(`@${config.allowedDomain}`) &&
      hostedDomain === config.allowedDomain;
    const isAllowedDevelopmentAccount = config.devAllowedEmail !== null &&
      email === config.devAllowedEmail &&
      email.endsWith('@gmail.com');
    if (!isInstitutionalAccount &&
      !isAllowedDevelopmentAccount) {
      throw new ForbiddenException('Only authorized institutional Google accounts are allowed');
    }
    if (!name) {
      throw new UnauthorizedException('Google account name is unavailable');
    }
    return {
      googleSubject: payload.sub,
      email,
      name,
    };
  }
}
