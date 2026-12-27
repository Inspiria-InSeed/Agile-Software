import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../common/dto/pagination.dto';

function trim(value: unknown) {
  return typeof value === 'string' ? value.trim() : value;
}

export const TASK_STATUSES = [
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'DONE',
] as const;

export class CreateStoryDto {
  @ApiProperty({ example: 'Create and manage projects', maxLength: 200 })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    example:
      'As a teacher, I want to create projects so that I can organize student work.',
    maxLength: 10000,
  })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;
}

export class SearchContentDto extends PaginationDto {
  @ApiPropertyOptional({
    description:
      'Search by title, description or exact issue key (documents: filename)',
    maxLength: 200,
  })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class ListTasksDto extends SearchContentDto {
  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assigneeId?: string;
}
