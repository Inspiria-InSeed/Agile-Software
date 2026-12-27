/**
 * TEST GUIDE
 * End-to-end tests for health. Covered suite: Health API (e2e). Arrange inputs/mocks,
 * execute the behavior and assert the expected result. These tests document the existing
 * contract; they do not change the application.
 */

import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { HealthModule } from '../src/health/health.module';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Health API (e2e)', () => {
  let app: INestApplication<App>;
  let queryRaw: jest.Mock;
  beforeEach(async () => {
    queryRaw = jest.fn();
    const moduleFixture = await Test.createTestingModule({
      imports: [PrismaModule, HealthModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: queryRaw })
      .compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });
  it('should return HTTP 200 when the database is available', async () => {
    queryRaw.mockResolvedValue([{ result: 1 }]);
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({
        status: 'ok',
        checks: {
          service: 'up',
          database: 'up',
        },
      });
  });
  it('should return HTTP 503 when the database is unavailable', async () => {
    queryRaw.mockRejectedValue(new Error('Database unavailable'));
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(503)
      .expect({
        status: 'error',
        checks: {
          service: 'up',
          database: 'down',
        },
      });
  });
  afterEach(async () => {
    await app.close();
  });
});
