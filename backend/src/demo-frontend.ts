import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

// Serve only the built Vite output. Keep API requests and missing assets out
// of the React fallback, including when a browser requests HTML.
export function mountDemoFrontend(app: NestExpressApplication, root: string) {
  const index = join(root, 'index.html');
  if (!existsSync(index) || existsSync(join(root, 'api'))) {
    throw new Error('Missing frontend build or reserved /api directory in frontend output');
  }
  app.useStaticAssets(root, { index: false, redirect: false, dotfiles: 'ignore' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!['GET', 'HEAD'].includes(req.method) ||
        /^\/(api|assets)(\/|$)/i.test(req.path) ||
        req.path.includes('.') || !req.accepts('html')) {
      return next();
    }
    res.set('Cache-Control', 'no-cache');
    res.sendFile(index);
  });
}
