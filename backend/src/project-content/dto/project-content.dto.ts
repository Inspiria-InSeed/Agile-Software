import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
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

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;

export class AssignTaskDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  assigneeId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'For reassignment, send the current owner ID. Omit or use null for an unassigned task.',
  })
  @IsOptional()
  @IsUUID()
  expectedAssigneeId?: string | null;

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn(TASK_STATUSES)
  expectedStatus?: (typeof TASK_STATUSES)[number];
}

export class CreateTaskDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiProperty({ example: 'Build the login form', maxLength: 200 })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ example: 'Email and password fields with validation', maxLength: 10000 })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES, default: 'MEDIUM' })
  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: (typeof TASK_PRIORITIES)[number];

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  storyPoints?: number;
}

export class UpdateTaskPriorityDto {
  @ApiProperty({ enum: TASK_PRIORITIES })
  @IsIn(TASK_PRIORITIES)
  priority!: (typeof TASK_PRIORITIES)[number];

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  expectedPriority?: (typeof TASK_PRIORITIES)[number];
}

export class UpdateTaskStatusDto {
  @ApiProperty({ enum: TASK_STATUSES, example: 'DONE' })
  @IsIn(TASK_STATUSES)
  status!: (typeof TASK_STATUSES)[number];
}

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
