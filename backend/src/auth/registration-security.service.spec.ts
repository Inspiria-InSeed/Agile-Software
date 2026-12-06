
import argon2 from 'argon2';
import { getRegistrationOtpKey } from '../config/registration-otp.config';
import {
  RegistrationSecurityService,
  REGISTRATION_OTP_EXPIRY_SECONDS,
} from './registration-security.service';

describe('RegistrationSecurityService', () => {
  const originalEnv = process.env;

  const testSecret = 'ab'.repeat(32);

  const registrationId =
    '550e8400-e29b-41d4-a716-446655440000';

  const otherRegistrationId =
    '550e8400-e29b-41d4-a716-446655440001';

  let service: RegistrationSecurityService;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      REGISTRATION_OTP_SECRET: testSecret,
    };

    service = new RegistrationSecurityService();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('OTP secret configuration', () => {
    it('should accept a valid 256-bit secret', () => {
      expect(getRegistrationOtpKey()).toEqual(
        Buffer.from(testSecret, 'hex'),
      );

      expect(getRegistrationOtpKey()).toHaveLength(32);
    });

    it('should reject a missing secret', () => {
      delete process.env.REGISTRATION_OTP_SECRET;

      expect(
        () => new RegistrationSecurityService(),
      ).toThrow(
        'REGISTRATION_OTP_SECRET must contain 64 hexadecimal characters',
      );
    });

    it.each([
      '',
      'replace-with-64-character-hex-secret',
      'a'.repeat(63),
      'a'.repeat(65),
      'z'.repeat(64),
      `${'a'.repeat(64)}\n`,
    ])('should reject malformed secret %j', (secret) => {
      process.env.REGISTRATION_OTP_SECRET = secret;

      expect(() => getRegistrationOtpKey()).toThrow(
        'REGISTRATION_OTP_SECRET must contain 64 hexadecimal characters',
      );
    });
  });

  describe('Password hashing', () => {
    it('should generate an Argon2id password hash', async () => {
      const password = 'TestPassword123!';

      const hash = await service.hashPassword(password);

      expect(hash).toMatch(/^\$argon2id\$/);
      expect(hash).not.toBe(password);

      await expect(
        argon2.verify(hash, password),
      ).resolves.toBe(true);
    });

    it('should reject an incorrect password', async () => {
      const hash = await service.hashPassword(
        'TestPassword123!',
      );

      await expect(
        argon2.verify(hash, 'WrongPassword123!'),
      ).resolves.toBe(false);
    });

    it('should generate independent password salts', async () => {
      const password = 'TestPassword123!';

      const firstHash = await service.hashPassword(password);
      const secondHash = await service.hashPassword(password);

      expect(firstHash).not.toBe(secondHash);

      await expect(
        argon2.verify(firstHash, password),
      ).resolves.toBe(true);

      await expect(
        argon2.verify(secondHash, password),
      ).resolves.toBe(true);
    });

    it('should preserve password whitespace', async () => {
      const password = '  TestPassword123!  ';

      const hash = await service.hashPassword(password);

      await expect(
        argon2.verify(hash, password),
      ).resolves.toBe(true);

      await expect(
        argon2.verify(hash, password.trim()),
      ).resolves.toBe(false);
    });
  });

  describe('OTP generation', () => {
    it('should generate a six-digit OTP string', () => {
      const otp = service.generateOtp();

      expect(typeof otp).toBe('string');
      expect(otp).toHaveLength(6);
      expect(otp).toMatch(/^[0-9]{6}$/);
    });

    it('should consistently generate valid OTP formats', () => {
      for (let index = 0; index < 100; index++) {
        const otp = service.generateOtp();

        expect(otp).toHaveLength(6);
        expect(otp).toMatch(/^[0-9]{6}$/);
      }
    });
  });

  describe('OTP hashing and verification', () => {
    it('should produce a 64-character hexadecimal hash', () => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
      expect(hash).not.toBe('123456');
    });

    it('should produce a consistent hash for the same challenge', () => {
      const firstHash = service.hashOtp(
        registrationId,
        '123456',
      );

      const secondHash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(firstHash).toBe(secondHash);
    });

    it('should verify the correct OTP', () => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(
        service.verifyOtp(
          registrationId,
          '123456',
          hash,
        ),
      ).toBe(true);
    });

    it('should reject an incorrect OTP', () => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(
        service.verifyOtp(
          registrationId,
          '654321',
          hash,
        ),
      ).toBe(false);
    });

    it('should preserve OTPs beginning with zero', () => {
      const hash = service.hashOtp(
        registrationId,
        '012345',
      );

      expect(
        service.verifyOtp(
          registrationId,
          '012345',
          hash,
        ),
      ).toBe(true);
    });

    it('should bind an OTP hash to its registration ID', () => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(
        service.hashOtp(
          otherRegistrationId,
          '123456',
        ),
      ).not.toBe(hash);

      expect(
        service.verifyOtp(
          otherRegistrationId,
          '123456',
          hash,
        ),
      ).toBe(false);
    });

    it('should normalize registration UUID case', () => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(
        service.verifyOtp(
          registrationId.toUpperCase(),
          '123456',
          hash,
        ),
      ).toBe(true);
    });

    it('should bind OTP hashing to the configured secret', () => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      process.env.REGISTRATION_OTP_SECRET =
        'cd'.repeat(32);

      const otherService =
        new RegistrationSecurityService();

      expect(
        otherService.hashOtp(
          registrationId,
          '123456',
        ),
      ).not.toBe(hash);

      expect(
        otherService.verifyOtp(
          registrationId,
          '123456',
          hash,
        ),
      ).toBe(false);
    });

    it.each([
      '',
      '12345',
      '1234567',
      'abcdef',
      '123 45',
      '123456\n',
    ])('should reject malformed OTP %j', (otp) => {
      const hash = service.hashOtp(
        registrationId,
        '123456',
      );

      expect(
        () => service.hashOtp(registrationId, otp),
      ).toThrow('Invalid OTP format');

      expect(
        service.verifyOtp(
          registrationId,
          otp,
          hash,
        ),
      ).toBe(false);
    });

    it.each([
      '',
      'invalid-hash',
      'a'.repeat(63),
      'a'.repeat(65),
      'z'.repeat(64),
    ])('should reject malformed stored hash %j', (hash) => {
      expect(
        service.verifyOtp(
          registrationId,
          '123456',
          hash,
        ),
      ).toBe(false);
    });

    it('should reject the previous OTP after hash replacement', () => {
      const replacementHash = service.hashOtp(
        registrationId,
        '654321',
      );

      expect(
        service.verifyOtp(
          registrationId,
          '123456',
          replacementHash,
        ),
      ).toBe(false);

      expect(
        service.verifyOtp(
          registrationId,
          '654321',
          replacementHash,
        ),
      ).toBe(true);
    });
  });

  describe('OTP expiry', () => {
    const issuedAt = new Date(
      '2026-12-06T10:00:00.000Z',
    );

    it('should use a 600-second expiry duration', () => {
      expect(REGISTRATION_OTP_EXPIRY_SECONDS).toBe(600);
    });

    it('should expire exactly 10 minutes after issuance', () => {
      const expiresAt =
        service.getOtpExpiresAt(issuedAt);

      expect(expiresAt.toISOString()).toBe(
        '2026-12-06T10:10:00.000Z',
      );
    });

    it('should accept a code before its expiry boundary', () => {
      const expiresAt =
        service.getOtpExpiresAt(issuedAt);

      expect(
        service.isOtpExpired(
          expiresAt,
          new Date('2026-12-06T10:09:59.999Z'),
        ),
      ).toBe(false);
    });

    it('should expire a code exactly at the expiry boundary', () => {
      const expiresAt =
        service.getOtpExpiresAt(issuedAt);

      expect(
        service.isOtpExpired(
          expiresAt,
          new Date('2026-12-06T10:10:00.000Z'),
        ),
      ).toBe(true);
    });

    it('should reject a code after its expiry boundary', () => {
      const expiresAt =
        service.getOtpExpiresAt(issuedAt);

      expect(
        service.isOtpExpired(
          expiresAt,
          new Date('2026-12-06T10:10:00.001Z'),
        ),
      ).toBe(true);
    });
  });
});
