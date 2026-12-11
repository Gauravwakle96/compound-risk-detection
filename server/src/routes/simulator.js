import { Router } from 'express';
import scenarios from '../../../shared/scenarios.json' with { type: 'json' };
import { getDb, resetData } from '../db/db.js';
import { buildZoneState } from '../services/evaluate.js';
import { getWatermark, ingestEvent } from '../services/ingest.js';

const SCENARIOS_BY_NAME = new Map(scenarios.map((s) => [s.name, s]));

function findOpenAlert(db, zoneId) {
  return db
    .prepare(
      "SELECT alert_id, risk_score, risk_level FROM alerts WHERE zone_id = ? AND status IN ('active', 'acknowledged', 'investigating')"
    )
    .get(zoneId);
}

function getHistoryCount(db, alertId) {
  return db
    .prepare('SELECT COUNT(*) AS cnt FROM alert_history WHERE alert_id = ?')
    .get(alertId).cnt;
}

export function createSimulatorRouter({ db = null, onAccepted } = {}) {
  const router = Router();

  router.get('/scenarios', (_req, res) => {
    res.json(
      scenarios.map(({ name, title, description, steps }) => ({
        name,
        title,
        description,
        steps,
      }))
    );
  });

  router.post('/start', (req, res, next) => {
    try {
      const scenarioName = req.body?.scenario;
      const scenario = typeof scenarioName === 'string' ? SCENARIOS_BY_NAME.get(scenarioName) : null;
      if (!scenario) {
        return res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: `Unknown scenario: ${String(scenarioName)}`,
          },
        });
      }

      const targetDb = db || getDb();
      resetData(targetDb);

      const baseMs = Math.floor(Date.now() / 60000) * 60000;
      const baseIso = new Date(baseMs).toISOString();

      const upsertState = targetDb.prepare(
        'INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      );
      upsertState.run('simulator_base_time', baseIso);
      upsertState.run('simulator_scenario', scenario.name);

      const steps = scenario.steps.map((step, index) => {
        const isDup = typeof step.dup_of === 'number';
        const src = isDup ? scenario.steps[step.dup_of] : step;
        const preview = {
          index,
          t: src.t,
          timestamp: new Date(baseMs + src.t * 1000).toISOString(),
          zone_id: src.zone_id,
          machine_id: src.machine_id,
          signal_type: src.signal_type,
          value: src.value,
          data_quality: src.data_quality ?? 'good',
        };
        if (isDup) {
          preview.dup_of = step.dup_of;
        }
        return preview;
      });

      return res.json({
        scenario: scenario.name,
        title: scenario.title,
        description: scenario.description,
        base_time: baseIso,
        steps,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/step', (req, res, next) => {
    try {
      const scenarioName = req.body?.scenario;
      const scenario = typeof scenarioName === 'string' ? SCENARIOS_BY_NAME.get(scenarioName) : null;
      if (!scenario) {
        return res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: `Unknown scenario: ${String(scenarioName)}`,
          },
        });
      }

      const index = req.body?.index;
      if (
        typeof index !== 'number' ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= scenario.steps.length
      ) {
        return res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: `Invalid step index: ${String(index)}`,
          },
        });
      }

      const targetDb = db || getDb();
      const baseRow = targetDb
        .prepare("SELECT value FROM app_state WHERE key = 'simulator_base_time'")
        .get();
      if (!baseRow) {
        return res.status(409).json({
          error: {
            code: 'SIMULATOR_NOT_STARTED',
            message: 'Simulator has not been started; call POST /api/simulator/start first',
          },
        });
      }

      const baseMs = Date.parse(baseRow.value);
      const step = scenario.steps[index];
      const src = typeof step.dup_of === 'number' ? scenario.steps[step.dup_of] : step;
      if (!src) {
        return res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: `Invalid dup_of reference at step ${index}`,
          },
        });
      }

      const payload = {
        timestamp: new Date(baseMs + src.t * 1000).toISOString(),
        zone_id: src.zone_id,
        machine_id: src.machine_id,
        signal_type: src.signal_type,
        value: src.value,
        data_quality: src.data_quality ?? 'good',
        source: 'simulator',
        scenario_tag: scenario.name,
      };

      const beforeAlert = findOpenAlert(targetDb, src.zone_id);
      const beforeHistoryCount = beforeAlert ? getHistoryCount(targetDb, beforeAlert.alert_id) : 0;

      const result = ingestEvent(targetDb, payload, { onAccepted });

      if (!result.ok) {
        const outcome = result.status === 409 ? 'duplicate' : 'invalid';
        const zoneState = buildZoneState(targetDb, src.zone_id, getWatermark(targetDb));
        return res.status(result.status).json({
          error: result.error,
          step_index: index,
          outcome,
          event: null,
          zone_state: zoneState,
          alerts_changed: { type: 'none' },
        });
      }

      const outcome = result.body.event.is_late ? 'late' : 'accepted';
      const afterAlert = findOpenAlert(targetDb, src.zone_id);
      const afterHistoryCount = afterAlert ? getHistoryCount(targetDb, afterAlert.alert_id) : 0;

      let alertsChanged = { type: 'none' };
      if (!beforeAlert && afterAlert) {
        alertsChanged = {
          type: 'created',
          alert_id: afterAlert.alert_id,
          risk_score: afterAlert.risk_score,
          risk_level: afterAlert.risk_level,
        };
      } else if (
        beforeAlert &&
        afterAlert &&
        beforeAlert.alert_id === afterAlert.alert_id &&
        afterHistoryCount > beforeHistoryCount
      ) {
        alertsChanged = {
          type: 'updated',
          alert_id: afterAlert.alert_id,
          risk_old: beforeAlert.risk_score,
          risk_new: afterAlert.risk_score,
        };
      }

      return res.json({
        step_index: index,
        outcome,
        event: result.body.event,
        zone_state: result.body.zone_state,
        alerts_changed: alertsChanged,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
