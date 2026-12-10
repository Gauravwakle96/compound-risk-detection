import { Router } from 'express';
import { getDb } from '../db/db.js';
import { ingestEvent } from '../services/ingest.js';

export function createEventsRouter({ db = null, onAccepted } = {}) {
  const router = Router();

  router.post('/', (req, res, next) => {
    try {
      const targetDb = db || getDb();
      const result = ingestEvent(targetDb, req.body, { onAccepted });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(201).json(result.body);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
