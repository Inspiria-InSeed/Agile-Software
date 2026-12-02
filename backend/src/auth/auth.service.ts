import {
  Injectable,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { GoogleAuthService } from './google-auth.service';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly googleAuthService: GoogleAuthService,
  ) {}

  async register(dto: RegisterDto) {
    const identity =
      await this.googleAuthService.verifyIdToken(dto.idToken);

    const existingUser = await this.prisma.user.findFirst({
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

    if (existingUser) {
      throw new ConflictException(
        'An account with this Google identity or email already exists',
      );
    }

    try {
      return await this.prisma.user.create({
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
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this Google identity or email already exists',
        );
      }

      throw error;
    }
  }
}