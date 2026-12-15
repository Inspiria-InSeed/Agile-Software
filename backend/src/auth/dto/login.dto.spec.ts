
import {
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { LoginDto } from './login.dto';
import { GoogleIdTokenDto } from './google-id-token.dto';

describe('Login DTO validation', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  const validLogin = {
    email: 'student@inspiria.edu.in',
    password: 'TestPassword123!',
  };

  const validGoogleToken =
    'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2lnbmF0dXJl';

  function validateLogin(
    body: Record<string, unknown>,
  ) {
    return pipe.transform(body, {
      type: 'body',
      metatype: LoginDto,
    });
  }

  function validateGoogleToken(
    body: Record<string, unknown>,
  ) {
    return pipe.transform(body, {
      type: 'body',
      metatype: GoogleIdTokenDto,
    });
  }

  describe('LoginDto', () => {
    it('should accept valid login credentials', async () => {
      await expect(
        validateLogin(validLogin),
      ).resolves.toMatchObject(validLogin);
    });

    it('should normalize email addresses', async () => {
      await expect(
        validateLogin({
          ...validLogin,
          email: '  STUDENT@INSPIRIA.EDU.IN  ',
        }),
      ).resolves.toMatchObject({
        email: 'student@inspiria.edu.in',
      });
    });

    it('should preserve password whitespace', async () => {
      const password = '  TestPassword123!  ';

      await expect(
        validateLogin({
          ...validLogin,
          password,
        }),
      ).resolves.toMatchObject({
        password,
      });
    });

    it('should preserve password case', async () => {
      const password = 'CaseSensitivePassword';

      await expect(
        validateLogin({
          ...validLogin,
          password,
        }),
      ).resolves.toMatchObject({
        password,
      });
    });

    it('should accept an existing Teacher email outside the student registration domain', async () => {
      await expect(
        validateLogin({
          ...validLogin,
          email: 'teacher@example.com',
        }),
      ).resolves.toMatchObject({
        email: 'teacher@example.com',
      });
    });

    it('should not enforce registration password length during login', async () => {
      await expect(
        validateLogin({
          ...validLogin,
          password: 'Short123',
        }),
      ).resolves.toMatchObject({
        password: 'Short123',
      });
    });

    it('should accept a password at the maximum input length', async () => {
      const password = 'a'.repeat(1024);

      await expect(
        validateLogin({
          ...validLogin,
          password,
        }),
      ).resolves.toMatchObject({
        password,
      });
    });

    it.each([
      { value: undefined },
      { value: null },
      { value: '' },
      { value: '   ' },
      { value: 'invalid-email' },
      { value: 'student@' },
      { value: '@inspiria.edu.in' },
      { value: 123456 },
      { value: {} },
      { value: [] },
      {
        value:
          `${'a'.repeat(250)}@inspiria.edu.in`,
      },
    ])('should reject invalid email input: %j', async ({
      value,
    }) => {
      await expect(
        validateLogin({
          ...validLogin,
          email: value,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      { value: undefined },
      { value: null },
      { value: '' },
      { value: 123456 },
      { value: {} },
      { value: [] },
      { value: 'a'.repeat(1025) },
    ])('should reject invalid password input: %j', async ({
      value,
    }) => {
      await expect(
        validateLogin({
          ...validLogin,
          password: value,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      { id: 'injected-id' },
      { userId: 'injected-user-id' },
      { globalRole: 'TEACHER' },
      { status: 'ACTIVE' },
      { passwordHash: 'injected-hash' },
      { googleSubject: 'injected-subject' },
      { confirmPassword: 'TestPassword123!' },
      { idToken: validGoogleToken },
      { refreshToken: 'injected-token' },
    ])('should reject unexpected login fields: %j', async (
      extra,
    ) => {
      await expect(
        validateLogin({
          ...validLogin,
          ...extra,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('GoogleIdTokenDto', () => {
    it('should accept a correctly formatted Google ID token', async () => {
      await expect(
        validateGoogleToken({
          idToken: validGoogleToken,
        }),
      ).resolves.toMatchObject({
        idToken: validGoogleToken,
      });
    });

    it('should preserve the original token without normalization', async () => {
      const result = await validateGoogleToken({
        idToken: validGoogleToken,
      });

      expect(result.idToken)
        .toBe(validGoogleToken);
    });

    it.each([
      { value: undefined },
      { value: null },
      { value: '' },
      { value: 123456 },
      { value: {} },
      { value: [] },
      { value: 'invalid-token' },
      { value: 'header.payload' },
      { value: 'header..signature' },
      { value: '.payload.signature' },
      { value: 'header.payload.' },
      { value: 'header.payload.signature.extra' },
      { value: 'header.payload.signature=' },
      { value: ` ${validGoogleToken}` },
      { value: `${validGoogleToken} ` },
      { value: `${validGoogleToken}\n` },
      {
        value:
          `${'a'.repeat(8192)}.payload.signature`,
      },
    ])('should reject invalid Google token input: %j', async ({
      value,
    }) => {
      await expect(
        validateGoogleToken({
          idToken: value,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      { email: 'other@inspiria.edu.in' },
      { name: 'Injected Name' },
      { password: 'InjectedPassword123!' },
      { userId: 'injected-user-id' },
      { globalRole: 'TEACHER' },
      { status: 'ACTIVE' },
      { googleSubject: 'injected-subject' },
      { accessToken: 'injected-access-token' },
      { refreshToken: 'injected-refresh-token' },
    ])('should reject unexpected Google authentication fields: %j', async (
      extra,
    ) => {
      await expect(
        validateGoogleToken({
          idToken: validGoogleToken,
          ...extra,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
