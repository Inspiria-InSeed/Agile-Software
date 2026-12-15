/**
 * FILE GUIDE
 * DTO for password login. Normalizes the email and validates the submitted credential
 * fields. Password verification itself belongs to PasswordAuthService.
 */

import { Transform } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsEmail,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    description: 'Registered account email address',
    example: 'student@inspiria.edu.in',
    maxLength: 254,
  })
  @Transform(({ value }: {
    value: unknown;
  }) => typeof value === 'string'
      ? value.trim().toLowerCase()
      : value)
  @IsString()
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;
  @ApiProperty({
    description: 'Existing account password',
    minLength: 1,
    maxLength: 1024,
    format: 'password',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  password!: string;
}
