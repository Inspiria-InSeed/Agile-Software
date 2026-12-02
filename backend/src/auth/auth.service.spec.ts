import {
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import type { GoogleAuthService } from './google-auth.service';
import { AuthService } from './auth.service';

describe('AuthService - Registration', () => {
  let service: AuthService;

  const prisma = {
    user: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  };

  const googleAuthService = {
    verifyIdToken: jest.fn(),
  };

  const identity = {
    googleSubject: 'google-user-123',
    email: 'student@inspiria.edu.in',
    name: 'Test Student',
  };

  const registeredUser = {
    id: 'test-user-id',
    email: identity.email,
    name: identity.name,
    globalRole: 'STUDENT',
    status: 'ACTIVE',
    createdAt: new Date(),
  };

  const dto = {
    idToken: 'test-google-token',
  };

  beforeEach(() => {
    jest.resetAllMocks();

    service = new AuthService(
      prisma as unknown as PrismaService,
      googleAuthService as unknown as GoogleAuthService,
    );

    googleAuthService.verifyIdToken.mockResolvedValue(identity);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue(registeredUser);
  });

  it('should register a new active student', async () => {
    const result = await service.register(dto);

    expect(result).toEqual(registeredUser);

    expect(googleAuthService.verifyIdToken)
      .toHaveBeenCalledWith(dto.idToken);

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        email: identity.email,
        name: identity.name,
        googleSubject: identity.googleSubject,
        passwordHash: null,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
      select: {
        id: true,
        email: true,
        name: true,
        globalRole: true,
        status: true,
        createdAt: true,
      },
    });
  });

  it('should check both email and Google subject', async () => {
    await service.register(dto);

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [
          { email: identity.email },
          { googleSubject: identity.googleSubject },
        ],
      },
      select: {
        id: true,
      },
    });
  });

  it('should reject an existing account', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'existing-user-id',
    });

    await expect(service.register(dto))
      .rejects.toThrow(ConflictException);

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('should reject an invalid Google identity', async () => {
    googleAuthService.verifyIdToken.mockRejectedValue(
      new UnauthorizedException('Invalid Google token'),
    );

    await expect(service.register(dto))
      .rejects.toThrow(UnauthorizedException);

    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('should not expose sensitive user fields', async () => {
    const result = await service.register(dto);

    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('googleSubject');
  });

  it('should handle concurrent duplicate registration', async () => {
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        {
          code: 'P2002',
          clientVersion: '7.10.1',
        },
      ),
    );

    await expect(service.register(dto))
      .rejects.toThrow(ConflictException);
  });

  it('should propagate unexpected database errors', async () => {
    const error = new Error('Database unavailable');

    prisma.user.create.mockRejectedValue(error);

    await expect(service.register(dto))
      .rejects.toBe(error);
  });
});