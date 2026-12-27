/**
 * TEST GUIDE
 * Automated tests for google auth.service. Covered suite: GoogleAuthService. Arrange
 * inputs/mocks, execute the behavior and assert the expected result. These tests document
 * the existing contract; they do not change the application.
 */

import { ForbiddenException, UnauthorizedException, } from '@nestjs/common';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import type { TokenPayload } from 'google-auth-library';
import { GoogleAuthService } from './google-auth.service';

describe('GoogleAuthService', () => {
  const originalEnv = process.env;
  const clientId = '123456789-test.apps.googleusercontent.com';
  let service: GoogleAuthService;
  const validPayload: TokenPayload = {
    iss: 'https://accounts.google.com',
    aud: clientId,
    sub: 'google-user-123',
    iat: 1700000000,
    exp: 1700003600,
    email: 'student@inspiria.edu.in',
    email_verified: true,
    name: 'Test Student',
    hd: 'inspiria.edu.in',
  };
  function mockToken(overrides: Partial<TokenPayload> = {}) {
    const ticket = new LoginTicket(undefined, {
      ...validPayload,
      ...overrides,
    });
    return jest
      .spyOn(OAuth2Client.prototype, 'verifyIdToken')
      .mockImplementation(() => Promise.resolve(ticket));
  }
  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      GOOGLE_CLIENT_ID: clientId,
      GOOGLE_ALLOWED_DOMAIN: 'inspiria.edu.in',
      GOOGLE_DEV_ALLOWED_EMAIL: 'developer@gmail.com',
    };
    service = new GoogleAuthService();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    process.env = originalEnv;
  });
  it('should accept a valid institutional account', async () => {
    const verifySpy = mockToken();
    await expect(service.verifyIdToken('test-token')).resolves.toEqual({
      googleSubject: 'google-user-123',
      email: 'student@inspiria.edu.in',
      name: 'Test Student',
    });
    expect(verifySpy).toHaveBeenCalledWith({
      idToken: 'test-token',
      audience: clientId,
    });
  });
  it('should reject an invalid Google token', async () => {
    jest
      .spyOn(OAuth2Client.prototype, 'verifyIdToken')
      .mockImplementation(() => Promise.reject(new Error('Invalid token')));
    await expect(service.verifyIdToken('invalid-token')).rejects.toThrow(UnauthorizedException);
  });
  it('should reject an unverified email', async () => {
    mockToken({ email_verified: false });
    await expect(service.verifyIdToken('test-token')).rejects.toThrow(UnauthorizedException);
  });
  it('should reject a missing Google subject', async () => {
    mockToken({ sub: '' });
    await expect(service.verifyIdToken('test-token')).rejects.toThrow(UnauthorizedException);
  });
  it('should reject an unauthorized email domain', async () => {
    mockToken({
      email: 'other@gmail.com',
      hd: undefined,
    });
    await expect(service.verifyIdToken('test-token')).rejects.toThrow(ForbiddenException);
  });
  it('should reject a missing institutional hosted domain', async () => {
    mockToken({ hd: undefined });
    await expect(service.verifyIdToken('test-token')).rejects.toThrow(ForbiddenException);
  });
  it('should accept the configured development Gmail', async () => {
    mockToken({
      email: 'developer@gmail.com',
      hd: undefined,
    });
    const result = await service.verifyIdToken('test-token');
    expect(result.email).toBe('developer@gmail.com');
  });
  it.each(['production', 'test', 'integration'])('should reject development Gmail in %s', async (environment) => {
    process.env.NODE_ENV = environment;
    mockToken({
      email: 'developer@gmail.com',
      hd: undefined,
    });
    await expect(service.verifyIdToken('test-token')).rejects.toThrow(ForbiddenException);
  });
  it('should reject a missing account name', async () => {
    mockToken({ name: undefined });
    await expect(service.verifyIdToken('test-token')).rejects.toThrow(UnauthorizedException);
  });
  it('should normalize email and name', async () => {
    mockToken({
      email: 'STUDENT@INSPIRIA.EDU.IN',
      name: '  Test Student  ',
    });
    const result = await service.verifyIdToken('test-token');
    expect(result.email).toBe('student@inspiria.edu.in');
    expect(result.name).toBe('Test Student');
  });
});
