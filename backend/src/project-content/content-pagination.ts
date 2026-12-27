import { BadRequestException } from '@nestjs/common';
import type { PaginationDto } from '../common/dto/pagination.dto';

export function contentPagination(query: PaginationDto) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 10;
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip) || skip < 0 || skip > 2147483647) {
    throw new BadRequestException('Page number is too large');
  }
  return { page, limit, skip };
}
