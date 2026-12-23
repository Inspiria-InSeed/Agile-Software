import { Transform } from 'class-transformer';
import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AppointLeaderDto {
  @ApiProperty({ format: 'uuid', description: 'ID of an active student already in the team' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsUUID('all')
  studentId!: string;
}
