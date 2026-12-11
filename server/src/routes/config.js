import { Router } from 'express';
import { WINDOW_OPTIONS } from '../../../shared/catalog.js';
import { getDb } from '../db/db.js';
import { evaluateAllZones, getWindowMinutes, setWindowMinutes } from '../services/evaluate.js';

export function createConfigRouter({ db = null } = {}) {
  const router = Router();

  router.get('/', (_req, res, next) => {
    try {
      const targetDb = db || getDb();
      return res.json({
        window_minutes: getWindowMinutes(targetDb),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/', (req, res, next) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request body must be a JSON object',
          },
        });
      }

      const { window_minutes } = body;
      if (typeof window_minutes !== 'number' || !WINDOW_OPTIONS.includes(window_minutes)) {
        return res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: `window_minutes must be one of ${WINDOW_OPTIONS.join(', ')}`,
          },
        });
      }

      const targetDb = db || getDb();
      setWindowMinutes(targetDb, window_minutes);
      evaluateAllZones(targetDb);

      return res.json({ window_minutes });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
