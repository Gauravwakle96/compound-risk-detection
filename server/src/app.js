import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createEventsRouter } from './routes/events.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp({ db = null, clientDistPath = DEFAULT_CLIENT_DIST, onAccepted } = {}) {
  const app = express();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/events', createEventsRouter({ db, onAccepted }));

  app.use('/api', (_req, _res, next) => {
    const err = new Error('API endpoint not found');
    err.status = 404;
    err.code = 'NOT_FOUND';
    next(err);
  });

  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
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
