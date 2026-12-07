import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import './server/db.ts';
import { registerAuthRoutes } from './server/auth.ts';
import { registerCoreRoutes } from './server/routes.ts';
import { registerImporterRoutes } from './server/importer.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '8mb' }));

  const apiRouter = express.Router();
  registerAuthRoutes(apiRouter);
  registerCoreRoutes(apiRouter);
  registerImporterRoutes(apiRouter);
  app.use(apiRouter);

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Recipedia server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Recipedia server:', err);
  process.exit(1);
});
