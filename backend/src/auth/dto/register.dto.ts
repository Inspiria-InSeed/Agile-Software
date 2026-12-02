import {
  IsString,
  IsNotEmpty,
  IsJWT,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({
    description: 'Google ID token obtained from Google Sign-In',
    type: String,
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @IsJWT({
    message: 'A valid Google ID token format is required',
  })
  idToken!: string;
}