/**
 * FILE GUIDE
 * Health HTTP endpoint. Returns the result of HealthService with a status code reflecting
 * database availability.
 */

import { Public } from '../auth/public.decorator';
import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {

  constructor(private readonly healthService: HealthService) { }

  // Translate the readiness check into an HTTP response.
  @Public()
  @Get()
  async getHealth(
    @Res() res: Response
  ) {
    const result = await this.healthService.check();
    const statusCode = result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    return res.status(statusCode).json(result);
  }
}
