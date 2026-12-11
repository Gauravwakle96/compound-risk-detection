import { Router } from 'express';
import { ZONES } from '../../../shared/catalog.js';
import { getDb } from '../db/db.js';
import { buildZoneState, getWindowMinutes } from '../services/evaluate.js';
import { getIngestCounts, getWatermark } from '../services/ingest.js';

export function formatAlertSummary(row) {
  return {
    alert_id: row.alert_id,
    zone_id: row.zone_id,
    status: row.status,
    risk_score: row.risk_score,
    risk_level: row.risk_level,
    confidence_score: row.confidence_score,
    compound_active: Boolean(row.compound_active),
    categories: JSON.parse(row.categories),
    created_asof: row.created_asof,
    updated_asof: row.updated_asof,
  };
}

export function createStateRouter({ db = null } = {}) {
  const router = Router();

  router.get('/', (_req, res, next) => {
    try {
      const targetDb = db || getDb();
      const asOf = getWatermark(targetDb);
      const windowMinutes = getWindowMinutes(targetDb);
      const zones = Object.keys(ZONES).map((zoneId) => buildZoneState(targetDb, zoneId, asOf));

      const alertRows = targetDb
        .prepare(
          `SELECT alert_id, zone_id, status, risk_score, risk_level, confidence_score,
                  compound_active, categories, created_asof, updated_asof
           FROM alerts
           ORDER BY
             CASE WHEN status = 'closed' THEN 1 ELSE 0 END ASC,
             risk_score DESC,
             updated_asof DESC,
             created_asof DESC`
        )
        .all();

      const recentEventRows = targetDb
        .prepare(
          `SELECT event_id, timestamp, zone_id, machine_id, category, signal_type,
                  value, unit, data_quality, reading_state, z_score, is_late
           FROM events
           ORDER BY timestamp DESC, created_at DESC, rowid DESC
           LIMIT 30`
        )
        .all();

      res.json({
        as_of: asOf,
        simulated: true,
        config: {
          window_minutes: windowMinutes,
        },
        zones,
        alerts: alertRows.map(formatAlertSummary),
        recent_events: recentEventRows.map((row) => ({
          ...row,
          is_late: Boolean(row.is_late),
        })),
        ingest: getIngestCounts(targetDb),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
