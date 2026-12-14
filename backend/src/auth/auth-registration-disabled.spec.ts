
import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import {
  Test,
  TestingModule,
} from '@nestjs/testing';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { GoogleAuthService } from './google-auth.service';

describe('Disabled registration API', () => {
  let app: INestApplication;
  const originalEnv = process.env;

  let googleAuthService: GoogleAuthService;

  const prisma = {
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const verifyIdToken = jest.fn();

  const googleDto = {
    idToken:
      'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2lnbmF0dXJl',
  };

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      REGISTRATION_ENABLED: 'false',
      LOGIN_ENABLED: 'false',
      JWT_SECRET: 'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
      REGISTRATION_OTP_SECRET: 'cd'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET: 'ef'.repeat(32),
    };

    const moduleRef: TestingModule =
      await Test.createTestingModule({
        imports: [
          AppModule.forRoot({
            NODE_ENV: 'development',
            REGISTRATION_ENABLED: 'false',
          }),
        ],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

    googleAuthService =
      moduleRef.get(GoogleAuthService);

    jest.spyOn(
      googleAuthService,
      'verifyIdToken',
    ).mockImplementation(verifyIdToken);

    app = moduleRef.createNestApplication();

    app.setGlobalPrefix('api');

    app.useGlobalFilters(
      new HttpExceptionFilter(),
    );

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();

    verifyIdToken.mockResolvedValue({
      googleSubject: 'test-google-subject',
      email: 'student@inspiria.edu.in',
      name: 'Test Student',
    });
  });

  afterAll(async () => {
    jest.restoreAllMocks();

    await app.close();
    process.env = originalEnv;
  });

  it('should reject the obsolete public Google registration endpoint', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post('/api/auth/register')
      .send(googleDto)
      .expect(404);

    expect(response.body.statusCode)
      .toBe(404);

    expect(response.body.success)
      .toBe(false);
  });

  it('should not verify Google tokens during public registration', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(googleDto)
      .expect(404);

    expect(verifyIdToken)
      .not.toHaveBeenCalled();
  });

  it('should not create or modify accounts through the removed endpoint', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(googleDto)
      .expect(404);

    expect(prisma.user.findFirst)
      .not.toHaveBeenCalled();

    expect(prisma.user.findUnique)
      .not.toHaveBeenCalled();

    expect(prisma.user.create)
      .not.toHaveBeenCalled();

    expect(prisma.user.update)
      .not.toHaveBeenCalled();

    expect(prisma.user.upsert)
      .not.toHaveBeenCalled();

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should preserve the Google authentication service', () => {
    expect(googleAuthService)
      .toBeInstanceOf(GoogleAuthService);

    expect(
      typeof googleAuthService.verifyIdToken,
    ).toBe('function');
  });

  it('should keep manual registration unavailable when registration is disabled', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Test Student',
        email: 'student@inspiria.edu.in',
        password: 'TestPassword123!',
        confirmPassword: 'TestPassword123!',
      })
      .expect(404);

    expect(prisma.user.create)
      .not.toHaveBeenCalled();
  });

  it('should keep verification and resend endpoints unavailable when registration is disabled', async () => {
    const registrationId =
      '550e8400-e29b-41d4-a716-446655440000';

    await request(app.getHttpServer())
      .post('/api/auth/register/verify')
      .send({
        registrationId,
        otp: '123456',
      })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/auth/register/resend')
      .send({
        registrationId,
      })
      .expect(404);

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should not expose disabled registration endpoints in Swagger', () => {
    const config = new DocumentBuilder()
      .setTitle('Agile Software API')
      .setVersion('1.0')
      .build();

    const document =
      SwaggerModule.createDocument(
        app,
        config,
      );

    expect(
      document.paths['/api/auth/register'],
    ).toBeUndefined();

    expect(
      document.paths['/api/auth/register/verify'],
    ).toBeUndefined();

    expect(
      document.paths['/api/auth/register/resend'],
    ).toBeUndefined();
  });
});
