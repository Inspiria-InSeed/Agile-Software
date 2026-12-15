
import {
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { ManualRegisterDto } from './manual-register.dto';
import { VerifyRegistrationDto } from './verify-registration.dto';
import { ResendRegistrationDto } from './resend-registration.dto';

describe('Registration DTO validation', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  const registrationId =
    '550e8400-e29b-41d4-a716-446655440000';

  const validRegistration = {
    name: 'Test Student',
    email: 'student@inspiria.edu.in',
    password: 'TestPassword123!',
    confirmPassword: 'TestPassword123!',
  };

  function validateRegistration(
    body: Record<string, unknown>,
  ) {
    return pipe.transform(body, {
      type: 'body',
      metatype: ManualRegisterDto,
    });
  }

  function validateVerification(
    body: Record<string, unknown>,
  ) {
    return pipe.transform(body, {
      type: 'body',
      metatype: VerifyRegistrationDto,
    });
  }

  function validateResend(
    body: Record<string, unknown>,
  ) {
    return pipe.transform(body, {
      type: 'body',
      metatype: ResendRegistrationDto,
    });
  }

  describe('ManualRegisterDto', () => {
    it('should accept valid registration details', async () => {
      await expect(
        validateRegistration(validRegistration),
      ).resolves.toMatchObject(validRegistration);
    });

    it('should trim the name and normalize the email', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          name: '  Test Student  ',
          email: '  STUDENT@INSPIRIA.EDU.IN  ',
        }),
      ).resolves.toMatchObject({
        name: 'Test Student',
        email: 'student@inspiria.edu.in',
      });
    });

    it('should preserve password whitespace', async () => {
      const password = '  TestPassword123!  ';

      await expect(
        validateRegistration({
          ...validRegistration,
          password,
          confirmPassword: password,
        }),
      ).resolves.toMatchObject({
        password,
        confirmPassword: password,
      });
    });

    it.each([
      'name',
      'email',
      'password',
      'confirmPassword',
    ])('should reject a missing %s', async (field) => {
      const body: Record<string, unknown> = {
        ...validRegistration,
      };

      delete body[field];

      await expect(
        validateRegistration(body),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject an empty name', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          name: '',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a whitespace-only name', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          name: '   ',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject names longer than 100 characters', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          name: 'a'.repeat(101),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept a 100-character name', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          name: 'a'.repeat(100),
        }),
      ).resolves.toBeDefined();
    });

    it.each([
      'student@gmail.com',
      'student@yahoo.com',
      'student@inspiria.com',
      'student@inspiria.edu.in.example.com',
      'student@fakeinspiria.edu.in',
      'student@sub.inspiria.edu.in',
      'invalid-email',
      '@inspiria.edu.in',
      '',
    ])('should reject invalid email %s', async (email) => {
      await expect(
        validateRegistration({
          ...validRegistration,
          email,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject email addresses longer than 254 characters', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          email: `${'a'.repeat(250)}@inspiria.edu.in`,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject passwords shorter than 12 characters', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          password: 'Short123!',
          confirmPassword: 'Short123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject passwords longer than 128 characters', async () => {
      const password = 'a'.repeat(129);

      await expect(
        validateRegistration({
          ...validRegistration,
          password,
          confirmPassword: password,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([12, 128])(
      'should accept a password of %i characters',
      async (length) => {
        const password = 'a'.repeat(length);

        await expect(
          validateRegistration({
            ...validRegistration,
            password,
            confirmPassword: password,
          }),
        ).resolves.toBeDefined();
      },
    );

    it('should reject mismatched passwords', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          confirmPassword: 'DifferentPassword123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject case-sensitive password mismatches', async () => {
      await expect(
        validateRegistration({
          ...validRegistration,
          confirmPassword:
            validRegistration.password.toLowerCase(),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      'name',
      'email',
      'password',
      'confirmPassword',
    ])('should reject numeric input for %s', async (field) => {
      await expect(
        validateRegistration({
          ...validRegistration,
          [field]: 123456,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      { globalRole: 'TEACHER' },
      { status: 'ACTIVE' },
      { id: registrationId },
      { passwordHash: 'injected-hash' },
      { googleSubject: 'injected-subject' },
      { idToken: 'unexpected-token' },
    ])('should reject unauthorized fields %j', async (extra) => {
      await expect(
        validateRegistration({
          ...validRegistration,
          ...extra,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('VerifyRegistrationDto', () => {
    it('should accept a valid registration ID and OTP', async () => {
      await expect(
        validateVerification({
          registrationId,
          otp: '123456',
        }),
      ).resolves.toMatchObject({
        registrationId,
        otp: '123456',
      });
    });

    it('should preserve OTPs starting with zero', async () => {
      await expect(
        validateVerification({
          registrationId,
          otp: '012345',
        }),
      ).resolves.toMatchObject({
        otp: '012345',
      });
    });

    it.each([
      '12345',
      '1234567',
      'abcdef',
      '123abc',
      '123 45',
      '123456\n',
      '',
      123456,
      null,
    ])('should reject invalid OTP %j', async (otp) => {
      await expect(
        validateVerification({
          registrationId,
          otp,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject an invalid registration ID', async () => {
      await expect(
        validateVerification({
          registrationId: 'invalid-uuid',
          otp: '123456',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a missing registration ID', async () => {
      await expect(
        validateVerification({
          otp: '123456',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a missing OTP', async () => {
      await expect(
        validateVerification({
          registrationId,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject unexpected verification fields', async () => {
      await expect(
        validateVerification({
          registrationId,
          otp: '123456',
          globalRole: 'TEACHER',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('ResendRegistrationDto', () => {
    it('should accept a valid registration ID', async () => {
      await expect(
        validateResend({
          registrationId,
        }),
      ).resolves.toMatchObject({
        registrationId,
      });
    });

    it('should reject an invalid registration ID', async () => {
      await expect(
        validateResend({
          registrationId: 'invalid-uuid',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a missing registration ID', async () => {
      await expect(
        validateResend({}),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      { email: 'other@inspiria.edu.in' },
      { password: 'NewPassword123!' },
      { otp: '123456' },
      { globalRole: 'TEACHER' },
    ])('should reject unexpected resend fields %j', async (extra) => {
      await expect(
        validateResend({
          registrationId,
          ...extra,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
