/**
 * FILE GUIDE
 * Checks a submitted password against the stored Argon2 hash and requires an active account
 * with an allowed role. A dummy hash and generic errors reduce account-existence leakage.
 */

import {
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createHash,
  randomBytes,
} from 'node:crypto';
import argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

export interface VerifiedPasswordIdentity {
  userId: string;
  email: string;
  credentialFingerprint: string;
}

// Hash the stored password hash to detect credential changes before a session is created.
export function getPasswordCredentialFingerprint(passwordHash: string): string {
  return createHash('sha256')
    .update(passwordHash, 'utf8')
    .digest('hex');
}

@Injectable()
export class PasswordAuthService implements OnModuleInit {
  private dummyPasswordHash?: string;

  constructor(private readonly prisma: PrismaService) { }

  // Prepare a dummy password hash at startup for comparable verification work on unknown
  // accounts.
  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await argon2.hash(randomBytes(32), {
      type: argon2.argon2id,
    });
  }

  // Look up the account, verify the password, check active status and return an internal
  // credential identity.
  async authenticate(dto: LoginDto): Promise<VerifiedPasswordIdentity> {
    const dummyHash = this.dummyPasswordHash;
    if (!dummyHash) {
      throw new Error('Password authentication is not initialized');
    }
    const email = dto.email.trim().toLowerCase();
    if (email.includes('\u0000') ||
      /[\uD800-\uDFFF]/u.test(email) ||
      /[\uD800-\uDFFF]/u.test(dto.password)) {
      throw this.invalidCredentials();
    }
    const account = await this.prisma.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        globalRole: true,
        status: true,
      },
    });
    // Perform password verification even when the
    // account does not exist or has no password.
    const storedHash = account?.passwordHash || dummyHash;
    let passwordValid = false;
    try {
      passwordValid = await argon2.verify(storedHash, dto.password);
    }
    catch {
      // Malformed hashes must not reveal account existence.
      await argon2.verify(dummyHash, dto.password);
      throw this.invalidCredentials();
    }
    if (!account ||
      !account.passwordHash ||
      !passwordValid ||
      account.status !== 'ACTIVE' ||
      (account.globalRole !== 'STUDENT' &&
        account.globalRole !== 'TEACHER')) {
      throw this.invalidCredentials();
    }
    // Internal authentication result.
    // Never serialize this object in an API response.
    return {
      userId: account.id,
      email: account.email,
      credentialFingerprint: getPasswordCredentialFingerprint(account.passwordHash),
    };
  }

  // Return a generic failure rather than revealing which credential check failed.
  private invalidCredentials(): UnauthorizedException {
    return new UnauthorizedException('Invalid email or password');
  }
}
