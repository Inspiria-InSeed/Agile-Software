
import {
  UnauthorizedException,
} from '@nestjs/common';
import { jest } from '@jest/globals';
import argon2 from 'argon2';
import type { PrismaService } from '../prisma/prisma.service';
import {
  PasswordAuthService,
  getPasswordCredentialFingerprint,
} from './password-auth.service';

interface TestAccount {
  id: string;
  email: string;
  passwordHash: string | null;
  globalRole: string;
  status: string;
}

describe('PasswordAuthService', () => {
  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const password = 'TestPassword123!';

  const email = 'student@inspiria.edu.in';

  let passwordHash: string;

  let service: PasswordAuthService;

  const findUnique = jest.fn<
    (args: unknown) => Promise<TestAccount | null>
  >();

  const prisma = {
    user: {
      findUnique,
    },
  } as unknown as PrismaService;

  function createAccount(
    overrides: Partial<TestAccount> = {},
  ): TestAccount {
    return {
      id: userId,
      email,
      passwordHash,
      globalRole: 'STUDENT',
      status: 'ACTIVE',
      ...overrides,
    };
  }

  beforeAll(async () => {
    passwordHash = await argon2.hash(
      password,
      {
        type: argon2.argon2id,
      },
    );

    service = new PasswordAuthService(prisma);

    await service.onModuleInit();
  });

  beforeEach(() => {
    findUnique.mockReset();

    findUnique.mockResolvedValue(
      createAccount(),
    );
  });

  it('should authenticate an active Student with the correct password', async () => {
    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).resolves.toEqual({
      userId,
      email,
      credentialFingerprint:
        getPasswordCredentialFingerprint(
          passwordHash,
        ),
    });
  });

  it('should authenticate an active Teacher', async () => {
    const teacherEmail =
      'teacher@inspiria.edu.in';

    findUnique.mockResolvedValue(
      createAccount({
        email: teacherEmail,
        globalRole: 'TEACHER',
      }),
    );

    await expect(
      service.authenticate({
        email: teacherEmail,
        password,
      }),
    ).resolves.toMatchObject({
      userId,
      email: teacherEmail,
    });
  });

  it('should normalize the email before database lookup', async () => {
    await service.authenticate({
      email: '  STUDENT@INSPIRIA.EDU.IN  ',
      password,
    });

    expect(findUnique).toHaveBeenCalledWith({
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
  });

  it('should reject an incorrect password', async () => {
    await expect(
      service.authenticate({
        email,
        password: 'WrongPassword123!',
      }),
    ).rejects.toThrow(
      'Invalid email or password',
    );
  });

  it('should reject a nonexistent account', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it.each([
    'PENDING',
    'DISABLED',
    'INACTIVE',
    'REJECTED',
    'UNKNOWN',
    '',
  ])('should reject an account with status %j', async (
    status,
  ) => {
    findUnique.mockResolvedValue(
      createAccount({
        status,
      }),
    );

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it.each([
    'ADMIN',
    'LEADER',
    'UNKNOWN',
    '',
  ])('should reject an unsupported global role %j', async (
    globalRole,
  ) => {
    findUnique.mockResolvedValue(
      createAccount({
        globalRole,
      }),
    );

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an account without a password', async () => {
    findUnique.mockResolvedValue(
      createAccount({
        passwordHash: null,
      }),
    );

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an empty stored password hash', async () => {
    findUnique.mockResolvedValue(
      createAccount({
        passwordHash: '',
      }),
    );

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject a malformed stored password hash', async () => {
    findUnique.mockResolvedValue(
      createAccount({
        passwordHash: 'invalid-argon2-hash',
      }),
    );

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      'Invalid email or password',
    );
  });

  it('should preserve password case sensitivity', async () => {
    await expect(
      service.authenticate({
        email,
        password: password.toLowerCase(),
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should not trim submitted passwords', async () => {
    await expect(
      service.authenticate({
        email,
        password: ` ${password} `,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should authenticate a password containing intentional whitespace', async () => {
    const spacedPassword =
      '  TestPassword123!  ';

    const spacedHash = await argon2.hash(
      spacedPassword,
    );

    findUnique.mockResolvedValue(
      createAccount({
        passwordHash: spacedHash,
      }),
    );

    await expect(
      service.authenticate({
        email,
        password: spacedPassword,
      }),
    ).resolves.toMatchObject({
      userId,
      email,
    });
  });

  it('should support an existing Teacher password shorter than the registration minimum', async () => {
    const teacherPassword = 'Short123';

    const teacherHash = await argon2.hash(
      teacherPassword,
    );

    findUnique.mockResolvedValue(
      createAccount({
        globalRole: 'TEACHER',
        passwordHash: teacherHash,
      }),
    );

    await expect(
      service.authenticate({
        email,
        password: teacherPassword,
      }),
    ).resolves.toMatchObject({
      userId,
    });
  });

  it('should reject an email containing a null character', async () => {
    await expect(
      service.authenticate({
        email: 'student\u0000@inspiria.edu.in',
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );

    expect(findUnique)
      .not.toHaveBeenCalled();
  });

  it('should reject malformed Unicode in an email', async () => {
    await expect(
      service.authenticate({
        email: 'student\uD800@inspiria.edu.in',
        password,
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );

    expect(findUnique)
      .not.toHaveBeenCalled();
  });

  it('should reject malformed Unicode in a password', async () => {
    await expect(
      service.authenticate({
        email,
        password: 'Password\uD800',
      }),
    ).rejects.toThrow(
      UnauthorizedException,
    );

    expect(findUnique)
      .not.toHaveBeenCalled();
  });

  it('should not return passwords or stored password hashes', async () => {
    const result =
      await service.authenticate({
        email,
        password,
      });

    expect(result)
      .not.toHaveProperty('password');

    expect(result)
      .not.toHaveProperty('passwordHash');

    expect(JSON.stringify(result))
      .not.toContain(passwordHash);
  });

  it('should generate a stable credential fingerprint', () => {
    const fingerprint =
      getPasswordCredentialFingerprint(
        passwordHash,
      );

    expect(fingerprint)
      .toMatch(/^[a-f0-9]{64}$/);

    expect(fingerprint).toBe(
      getPasswordCredentialFingerprint(
        passwordHash,
      ),
    );

    expect(fingerprint)
      .not.toBe(passwordHash);
  });

  it('should produce a different fingerprint after password hash replacement', async () => {
    const replacementHash =
      await argon2.hash(
        'ReplacementPassword123!',
      );

    expect(
      getPasswordCredentialFingerprint(
        replacementHash,
      ),
    ).not.toBe(
      getPasswordCredentialFingerprint(
        passwordHash,
      ),
    );
  });

  it('should propagate unexpected database failures', async () => {
    findUnique.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(
      service.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      'Database unavailable',
    );
  });

  it('should refuse authentication before initialization', async () => {
    const uninitializedService =
      new PasswordAuthService(prisma);

    await expect(
      uninitializedService.authenticate({
        email,
        password,
      }),
    ).rejects.toThrow(
      'Password authentication is not initialized',
    );

    expect(findUnique)
      .not.toHaveBeenCalled();
  });
});
