/**
 * FILE GUIDE
 * Input contract for resending an OTP: the client identifies a pending registration by its
 * UUID.
 */

import {
  IsString,
  IsNotEmpty,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResendRegistrationDto {
  @ApiProperty({
    description: 'Registration verification identifier',
    format: 'uuid',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsNotEmpty()
  @IsUUID()
  registrationId!: string;
}
