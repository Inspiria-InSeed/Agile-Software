/**
 * FILE GUIDE
 * Teacher API input types: account role/status enums, search/pagination, creation, status
 * update and role update. Validation decorators enforce inputs; Swagger decorators describe
 * request fields.
 */

import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';

export enum GlobalRole {
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER'
}

export enum UserStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED'
}

export class ListAccountsQueryDto {
  @IsOptional()
  @IsEnum(GlobalRole)
  role?: GlobalRole;
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateAccountDto {
  @ApiProperty({
    example: 'test-student@example.in',
  })
  @IsEmail()
  @MaxLength(255)
  @Transform(({ value }) => typeof value === 'string'
    ? value.trim().toLowerCase()
    : value)
  email!: string;
  @ApiProperty({
    example: 'Test Student',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @Transform(({ value }) => typeof value === 'string'
    ? value.trim()
    : value)
  name!: string;
  @ApiPropertyOptional({
    enum: GlobalRole,
    default: GlobalRole.STUDENT,
  })
  @IsOptional()
  @IsEnum(GlobalRole)
  globalRole?: GlobalRole = GlobalRole.STUDENT;
  @ApiPropertyOptional({
    enum: UserStatus,
    default: UserStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus = UserStatus.ACTIVE;
  @ApiPropertyOptional({
    minLength: 8,
    maxLength: 128,
    writeOnly: true,
    format: 'password',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class UpdateAccountStatusDto {
  @ApiProperty({
    enum: UserStatus,
  })
  @IsEnum(UserStatus)
  status!: UserStatus;
  @ApiPropertyOptional({
    maxLength: 500,
    example: 'Account status changed for testing',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) => typeof value === 'string'
    ? value.trim()
    : value)
  reason?: string;
}

export class UpdateAccountRoleDto {
  @ApiProperty({
    enum: GlobalRole,
  })
  @IsEnum(GlobalRole)
  globalRole!: GlobalRole;
  @ApiPropertyOptional({
    maxLength: 500,
    example: 'Account role changed for testing',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) => typeof value === 'string'
    ? value.trim()
    : value)
  reason?: string;
}
