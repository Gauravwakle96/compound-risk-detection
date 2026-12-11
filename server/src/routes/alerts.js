import { Router } from 'express';
import playbook from '../../../shared/playbook.json' with { type: 'json' };
import { getDb } from '../db/db.js';
import { evaluateConfidenceAndFeeds } from '../engine/confidence.js';
import { explain } from '../engine/explain.js';
import { recommend } from '../engine/recommend.js';
import { getWindowMinutes } from '../services/evaluate.js';
import { getWatermark } from '../services/ingest.js';
import { formatAlertSummary } from './state.js';

const VALID_STATUSES = new Set(['active', 'acknowledged', 'investigating', 'closed']);

const ALLOWED_TRANSITIONS = {
  active: new Set(['acknowledged', 'investigating', 'closed']),
  acknowledged: new Set(['investigating', 'closed']),
  investigating: new Set(['closed']),
  closed: new Set(),
};

export function getAlertDetail(db, alertId) {
  const alertRow = db.prepare('SELECT * FROM alerts WHERE alert_id = ?').get(alertId);
  if (!alertRow) {
    return null;
  }

  const evidenceRows = db
    .prepare(
      `SELECT ae.event_id, ae.category, e.signal_type, e.machine_id, e.value, e.unit,
              e.baseline_min, e.baseline_max, e.timestamp, e.reading_state, e.z_score,
              ae.contribution, ae.peak_contribution, ae.state, ae.is_late, e.data_quality
       FROM alert_evidence ae
       JOIN events e ON e.event_id = ae.event_id
       WHERE ae.alert_id = ?
       ORDER BY e.timestamp ASC, e.rowid ASC`
    )
    .all(alertId);

  const evidence = evidenceRows.map((row) => ({
    ...row,
    is_late: Boolean(row.is_late),
  }));

  const windowMinutes = getWindowMinutes(db);
  const asOf =
    alertRow.status === 'closed'
      ? alertRow.updated_asof
      : (getWatermark(db) ?? alertRow.updated_asof);
  const zoneEvents = db
    .prepare(
      'SELECT rowid, * FROM events WHERE zone_id = ? ORDER BY timestamp ASC, created_at ASC, rowid ASC'
    )
    .all(alertRow.zone_id);
  const { confidence_factors } = evaluateConfidenceAndFeeds(zoneEvents, {
    asOf,
    windowMs: windowMinutes * 60 * 1000,
  });

  const activeEvidence = evidence.filter((e) => e.state === 'active');
  const explanation = explain({
    zone_id: alertRow.zone_id,
    conditions: activeEvidence,
    confidence_factors,
    windowMinutes,
  });
  const recommendations = recommend(activeEvidence, playbook);

  const historyRows = db
    .prepare('SELECT action, at_asof, previous, new, note FROM alert_history WHERE alert_id = ? ORDER BY id ASC')
    .all(alertId);
  const history = historyRows.map((row) => ({
    action: row.action,
    at_asof: row.at_asof,
    previous: row.previous ? JSON.parse(row.previous) : null,
    new: row.new ? JSON.parse(row.new) : null,
    note: row.note ?? null,
  }));

  return {
    ...formatAlertSummary(alertRow),
    explanation,
    evidence,
    confidence_factors,
    recommendations,
    history,
  };
}

export function createAlertsRouter({ db = null } = {}) {
  const router = Router();

  router.get('/:id', (req, res, next) => {
    try {
      const targetDb = db || getDb();
      const detail = getAlertDetail(targetDb, req.params.id);
      if (!detail) {
        return res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: `Alert not found: ${req.params.id}`,
          },
        });
      }
      return res.json(detail);
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/status', (req, res, next) => {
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

      const { status, note } = body;
      if (typeof status !== 'string' || !VALID_STATUSES.has(status)) {
        return res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: `Invalid status value: ${String(status)}`,
          },
        });
      }

      if (note !== undefined && note !== null && typeof note !== 'string') {
        return res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'note must be a string if provided',
          },
        });
      }

      const targetDb = db || getDb();
      const alertId = req.params.id;
      const resolvedNote = note ?? null;

      const txResult = targetDb.transaction(() => {
        const current = targetDb.prepare('SELECT * FROM alerts WHERE alert_id = ?').get(alertId);
        if (!current) {
          return {
            ok: false,
            status: 404,
            error: {
              code: 'NOT_FOUND',
              message: `Alert not found: ${alertId}`,
            },
          };
        }

        const allowed = ALLOWED_TRANSITIONS[current.status];
        if (!allowed || !allowed.has(status)) {
          return {
            ok: false,
            status: 409,
            error: {
              code: 'INVALID_TRANSITION',
              message: `Cannot transition alert from ${current.status} to ${status}`,
            },
          };
        }

        const atAsof = getWatermark(targetDb) ?? current.updated_asof;
        const upd = targetDb
          .prepare('UPDATE alerts SET status = ?, updated_asof = ? WHERE alert_id = ? AND status = ?')
          .run(status, atAsof, alertId, current.status);

        if (upd.changes === 0) {
          return {
            ok: false,
            status: 409,
            error: {
              code: 'INVALID_TRANSITION',
              message: 'Alert status changed concurrently',
            },
          };
        }

        const baseSummary = {
          risk_score: current.risk_score,
          risk_level: current.risk_level,
          confidence_score: current.confidence_score,
          compound_active: Boolean(current.compound_active),
          categories: JSON.parse(current.categories),
        };
        const prevSummary = { status: current.status, ...baseSummary };
        const nextSummary = { status, ...baseSummary };

        targetDb
          .prepare(
            `INSERT INTO alert_history (
              alert_id, action, previous, new, note, at_asof, created_at
            ) VALUES (?, 'status_changed', ?, ?, ?, ?, ?)`
          )
          .run(
            alertId,
            JSON.stringify(prevSummary),
            JSON.stringify(nextSummary),
            resolvedNote,
            atAsof,
            atAsof
          );

        return { ok: true };
      })();

      if (!txResult.ok) {
        return res.status(txResult.status).json({ error: txResult.error });
      }

      return res.json(getAlertDetail(targetDb, alertId));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
