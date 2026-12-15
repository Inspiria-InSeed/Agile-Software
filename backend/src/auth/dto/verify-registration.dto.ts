/**
 * FILE GUIDE
 * Input contract for verifying a pending registration with its UUID and six-digit OTP.
 */

import {
  IsString,
  IsNotEmpty,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyRegistrationDto {
  @ApiProperty({
    description: 'Registration verification identifier',
    format: 'uuid',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsNotEmpty()
  @IsUUID()
  registrationId!: string;
  @ApiProperty({
    description: 'Six-digit email verification code',
    example: '012345',
    minLength: 6,
    maxLength: 6,
    pattern: '^[0-9]{6}$',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  @Matches(/^[0-9]{6}$/, {
    message: 'OTP must contain exactly six numeric digits',
  })
  otp!: string;
}
