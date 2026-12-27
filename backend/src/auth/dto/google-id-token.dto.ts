/**
 * FILE GUIDE
 * DTO (Data Transfer Object) describing the Google ID token request. Validation decorators
 * reject malformed input before the service runs.
 */

import {
  IsString,
  IsNotEmpty,
  MaxLength,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GoogleIdTokenDto {
  @ApiProperty({
    description: 'Google ID token obtained through Google authentication',
    minLength: 1,
    maxLength: 8192,
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  @Matches(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, {
    message: 'Invalid Google ID token format',
  })
  idToken!: string;
}
