import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { getDb, resetData } from './db/db.js';
import { createAlertsRouter } from './routes/alerts.js';
import { createConfigRouter } from './routes/config.js';
import { createEventsRouter } from './routes/events.js';
import { createSimulatorRouter } from './routes/simulator.js';
import { createStateRouter } from './routes/state.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp({
  db = null,
  clientDistDir,
  clientDistPath = DEFAULT_CLIENT_DIST,
  onAccepted,
} = {}) {
  const resolvedClientDist = clientDistDir ?? clientDistPath;
  const app = express();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/state', createStateRouter({ db }));
  app.use('/api/alerts', createAlertsRouter({ db }));
  app.use('/api/config', createConfigRouter({ db }));
  app.use('/api/events', createEventsRouter({ db, onAccepted }));
  app.use('/api/simulator', createSimulatorRouter({ db, onAccepted }));

  app.post('/api/reset', (_req, res, next) => {
    try {
      if (process.env.ENABLE_RESET !== 'true') {
        return res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Reset is disabled',
          },
        });
      }
      resetData(db || getDb());
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  app.use('/api', (_req, _res, next) => {
    const err = new Error('API endpoint not found');
    err.status = 404;
    err.code = 'NOT_FOUND';
    next(err);
  });

  if (resolvedClientDist && fs.existsSync(resolvedClientDist)) {
    app.use(express.static(resolvedClientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedClientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    const isJsonSyntaxError = err instanceof SyntaxError && err.status === 400 && 'body' in err;
    const status = isJsonSyntaxError ? 400 : err.status || 500;
    const code = isJsonSyntaxError ? 'INVALID_JSON' : err.code || 'INTERNAL_ERROR';
    const message = isJsonSyntaxError
      ? 'Malformed JSON request body'
      : err.message || 'Internal server error';

    res.status(status).json({
      error: {
        code,
        message,
      },
    });
  });

  return app;
}

const app = createApp();
export default app;
