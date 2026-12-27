/**
 * FILE GUIDE
 * Registration input contract. Validates name, institutional email, password constraints
 * and confirmation. A valid DTO is not yet proof of email ownership.
 */

import { Transform } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsEmail,
  Length,
  MaxLength,
  Matches,
  Validate,
  ValidatorConstraint,
} from 'class-validator';
import type {
  ValidationArguments,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

@ValidatorConstraint({
  name: 'passwordsMatch',
  async: false,
})
class PasswordsMatchConstraint implements ValidatorConstraintInterface {

  validate(value: unknown, args: ValidationArguments): boolean {
    const object = args.object as ManualRegisterDto;
    return (typeof value === 'string' &&
      typeof object.password === 'string' &&
      value === object.password);
  }

  defaultMessage(): string {
    return 'Passwords do not match';
  }
}

export class ManualRegisterDto {
  @ApiProperty({
    description: 'Full name of the student',
    example: 'Test Student',
    minLength: 1,
    maxLength: 100,
  })
  @Transform(({ value }: {
    value: unknown;
  }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;
  @ApiProperty({
    description: 'Inspiria institutional email address',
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
  @Matches(/@inspiria\.edu\.in$/, {
    message: 'Only Inspiria institutional emails are allowed',
  })
  email!: string;
  @ApiProperty({
    description: 'Account password',
    minLength: 12,
    maxLength: 128,
    format: 'password',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @Length(12, 128)
  password!: string;
  @ApiProperty({
    description: 'Confirmation of account password',
    minLength: 12,
    maxLength: 128,
    format: 'password',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @Length(12, 128)
  @Validate(PasswordsMatchConstraint)
  confirmPassword!: string;
}
