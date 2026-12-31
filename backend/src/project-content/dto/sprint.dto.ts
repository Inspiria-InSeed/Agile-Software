import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsIn,
  ValidateIf,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
} from '@nestjs/swagger';

function trim(value: unknown) {
  return typeof value === 'string' ? value.trim() : value;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class CreateSprintDto {
  @ApiProperty({ example: 'Sprint 1', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({
    example: 'Finish registration and login screens',
    maxLength: 1000,
  })
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  goal?: string;

  @ApiPropertyOptional({ example: '2026-12-28', description: 'YYYY-MM-DD' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'plannedStartDate must use YYYY-MM-DD' })
  @IsDateString({ strict: true })
  plannedStartDate?: string;

  @ApiPropertyOptional({ example: '2027-01-04', description: 'YYYY-MM-DD' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'plannedEndDate must use YYYY-MM-DD' })
  @IsDateString({ strict: true })
  plannedEndDate?: string;
}

// Every field optional: send only what changes.
export class UpdateSprintDto extends PartialType(CreateSprintDto) {
  @ApiPropertyOptional({ type: [String], description: 'Unfinished backlog tasks to add' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  addTaskIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Unfinished sprint tasks to return to backlog' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  removeTaskIds?: string[];
}

export class AddSprintTasksDto {
  @ApiProperty({
    type: [String],
    description: 'IDs of tasks from this project (at most 50)',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  taskIds!: string[];
}

export class MoveSprintTaskDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  targetSprintId!: string;
}

export class CompleteSprintDto {
  @ApiPropertyOptional({
    enum: ['BACKLOG', 'SPRINT'],
    description: 'Required when the active sprint still has unfinished tasks.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn(['BACKLOG', 'SPRINT'])
  destination?: 'BACKLOG' | 'SPRINT';

  @ApiPropertyOptional({ description: 'Planned sprint in this project, only for SPRINT.' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  targetSprintId?: string;
}
