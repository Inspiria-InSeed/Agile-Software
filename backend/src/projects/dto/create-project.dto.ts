import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export class CreateProjectDto {
  @ApiProperty({ example: 'Agile Software', maxLength: 200 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiProperty({ example: 'AS', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.trim().toUpperCase()
      : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^\S+$/, {
    message: 'Project key must not contain spaces',
  })
  key!: string;

  @ApiPropertyOptional({
    example: 'Agile project management for student teams.',
    maxLength: 5000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({
    enum: ['SCRUM', 'KANBAN'],
    default: 'SCRUM',
  })
  @IsOptional()
  @IsIn(['SCRUM', 'KANBAN'])
  type?: 'SCRUM' | 'KANBAN';
}