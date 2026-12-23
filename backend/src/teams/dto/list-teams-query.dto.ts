import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class ListTeamsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ example: 'Alpha', maxLength: 200 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({ enum: ['FREE', 'OCCUPIED'] })
  @IsOptional()
  @IsIn(['FREE', 'OCCUPIED'])
  availability?: 'FREE' | 'OCCUPIED';
}
