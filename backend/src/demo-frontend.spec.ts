import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';
import { mountDemoFrontend } from './demo-frontend';

describe('Hosted demo routing', () => {
  let app: NestExpressApplication;
  const root = mkdtempSync(join(tmpdir(), 'agile-ui-'));
  beforeAll(async () => {
    writeFileSync(join(root, 'index.html'), '<main>Workspace</main>');
    mkdirSync(join(root, 'assets'));
    writeFileSync(join(root, 'assets', 'app.js'), 'void 0');
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: { check: () => ({ status: 'ok' }) } }],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api');
    mountDemoFrontend(app, root);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    rmSync(root, { recursive: true, force: true });
  });

  it.each(['/', '/register', '/verify-email', '/sign-in', '/teacher/project/abc?tab=teams'])(
    'serves React for browser navigation to %s', async (path) => {
      await request(app.getHttpServer()).get(path).accept('html')
        .expect(200, '<main>Workspace</main>');
    },
  );
  it('serves the built assets', async () => {
    await request(app.getHttpServer()).get('/assets/app.js').expect(200, 'void 0');
  });
  it('preserves Nest API responses', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200, { status: 'ok' });
    await request(app.getHttpServer()).post('/api/unknown').expect(404);
  });
  it.each(['/api', '/api/unknown', '/assets/missing.js', '/backend/package.json'])(
    'does not fall back to React for %s', async (path) => {
      await request(app.getHttpServer()).get(path).accept('html').expect(404);
    },
  );
});
