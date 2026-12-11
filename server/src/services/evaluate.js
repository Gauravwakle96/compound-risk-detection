import crypto from 'node:crypto';
import { DEFAULT_WINDOW_MINUTES, WINDOW_OPTIONS, ZONES } from '../../../shared/catalog.js';
import { activeConditions, watchReadings } from '../engine/conditions.js';
import { evaluateConfidenceAndFeeds } from '../engine/confidence.js';
import { correlate, round2, scoreRisk, severityFactor } from '../engine/risk.js';

function getWatermarkFromDb(db) {
  const row = db.prepare('SELECT MAX(timestamp) AS max_ts FROM events').get();
  return row?.max_ts ?? null;
}

export function getWindowMinutes(db) {
  const row = db.prepare("SELECT value FROM app_state WHERE key = 'window_minutes'").get();
  if (!row) return DEFAULT_WINDOW_MINUTES;
  const parsed = Number(row.value);
  return WINDOW_OPTIONS.includes(parsed) ? parsed : DEFAULT_WINDOW_MINUTES;
}

export function setWindowMinutes(db, minutes) {
  if (!WINDOW_OPTIONS.includes(minutes)) {
    throw new Error(`Invalid window_minutes: ${minutes}`);
  }
  db.prepare(
    "INSERT INTO app_state (key, value) VALUES ('window_minutes', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(String(minutes));
  return minutes;
}

function normalizeAsOf(asOf) {
  if (asOf === null || asOf === undefined) return null;
  const ms = typeof asOf === 'number' ? asOf : Date.parse(asOf);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function loadZoneEvents(db, zoneId) {
  return db
    .prepare(
      'SELECT rowid, * FROM events WHERE zone_id = ? ORDER BY timestamp ASC, created_at ASC, rowid ASC'
    )
    .all(zoneId);
}

function computeZonePipeline(zoneId, zoneEvents, asOfIso, windowMs) {
  const conditions = activeConditions(zoneEvents, { asOf: asOfIso, windowMs, zoneId });
  const watches = watchReadings(zoneEvents, { asOf: asOfIso, windowMs, zoneId });
  const correlated = correlate(conditions);
  const risk = scoreRisk(correlated);
  const conf = evaluateConfidenceAndFeeds(zoneEvents, { asOf: asOfIso, windowMs });
  const contribByEventId = new Map(risk.contributions.map((c) => [c.event_id, c.contribution]));

  return {
    conditions,
    watches,
    correlated,
    risk,
    conf,
    contribByEventId,
  };
}

function formatCondition(evt, contribByEventId) {
  return {
    event_id: evt.event_id,
    zone_id: evt.zone_id,
    machine_id: evt.machine_id,
    category: evt.category,
    signal_type: evt.signal_type,
    value: evt.value,
    unit: evt.unit,
    baseline_min: evt.baseline_min,
    baseline_max: evt.baseline_max,
    timestamp: evt.timestamp,
    z_score: evt.z_score,
    severity: round2(severityFactor(evt)),
    contribution: contribByEventId.get(evt.event_id) ?? 0,
  };
}

function formatWatch(evt) {
  return {
    event_id: evt.event_id,
    zone_id: evt.zone_id,
    machine_id: evt.machine_id,
    category: evt.category,
    signal_type: evt.signal_type,
    value: evt.value,
    unit: evt.unit,
    baseline_min: evt.baseline_min,
    baseline_max: evt.baseline_max,
    timestamp: evt.timestamp,
    z_score: evt.z_score,
    severity: round2(severityFactor(evt)),
    reading_state: 'watch',
  };
}

function assembleZoneState(zoneId, pipeline) {
  const zone = ZONES[zoneId];
  return {
    zone_id: zoneId,
    name: zone.name,
    compound_active: pipeline.risk.compound,
    risk_score: pipeline.risk.risk_score,
    risk_level: pipeline.risk.risk_level,
    confidence_score: pipeline.conf.confidence_score,
    conditions: pipeline.conditions.map((c) => formatCondition(c, pipeline.contribByEventId)),
    watch: pipeline.watches.map(formatWatch),
    feeds: pipeline.conf.feeds,
  };
}

/**
 * Pure read-only ZoneState builder per SPEC §7, §7a, R5.
 */
export function buildZoneState(db, zone_id, asOf) {
  if (!ZONES[zone_id]) {
    throw new Error(`Unknown zone_id: ${zone_id}`);
  }
  const resolvedAsOf = asOf === undefined ? getWatermarkFromDb(db) : asOf;
  const asOfIso = normalizeAsOf(resolvedAsOf);
  const windowMs = getWindowMinutes(db) * 60 * 1000;
  const zoneEvents = asOfIso ? loadZoneEvents(db, zone_id) : [];
  const pipeline = computeZonePipeline(zone_id, zoneEvents, asOfIso, windowMs);
  return assembleZoneState(zone_id, pipeline);
}

/**
 * Evaluate a zone at asOf and reconcile alerts, alert_evidence, and alert_history (§5.7, R6).
 * This is the ONLY evaluation function that writes alert state to the DB.
 */
export function evaluateZone(db, zone_id, asOf) {
  if (!ZONES[zone_id]) {
    throw new Error(`Unknown zone_id: ${zone_id}`);
  }

  const resolvedAsOf = asOf === undefined ? getWatermarkFromDb(db) : asOf;
  const asOfIso = normalizeAsOf(resolvedAsOf);
  const windowMs = getWindowMinutes(db) * 60 * 1000;

  if (!asOfIso) {
    const emptyPipeline = computeZonePipeline(zone_id, [], null, windowMs);
    return assembleZoneState(zone_id, emptyPipeline);
  }

  const asOfMs = Date.parse(asOfIso);
  const zoneEvents = loadZoneEvents(db, zone_id);
  const pipeline = computeZonePipeline(zone_id, zoneEvents, asOfIso, windowMs);
  const { conditions, conf } = pipeline;
  const nowIso = new Date().toISOString();

  db.transaction(() => {
    // Events attached to any CLOSED alert in this zone are consumed and cannot seed or join a new alert.
    const consumedRows = db
      .prepare(
        `SELECT DISTINCT ae.event_id
         FROM alert_evidence ae
         JOIN alerts a ON a.alert_id = ae.alert_id
         WHERE a.zone_id = ? AND a.status = 'closed'`
      )
      .all(zone_id);
    const consumedEventIds = new Set(consumedRows.map((r) => r.event_id));

    const alertConditions = conditions.filter((c) => !consumedEventIds.has(c.event_id));
    const alertCorrelated = correlate(alertConditions);
    const alertRisk = scoreRisk(alertCorrelated);
    const alertCategories = alertRisk.contributions.map((c) => c.category);
    const alertContribByEventId = new Map(
      alertRisk.contributions.map((c) => [c.event_id, c.contribution])
    );

    const openAlert = db
      .prepare(
        "SELECT * FROM alerts WHERE zone_id = ? AND status IN ('active', 'acknowledged', 'investigating')"
      )
      .get(zone_id);

    if (!openAlert) {
      if (!alertRisk.compound) {
        return;
      }

      const alertId = `alt_${crypto.randomBytes(4).toString('hex')}`;
      db.prepare(
        `INSERT INTO alerts (
          alert_id, zone_id, status, risk_score, risk_level, confidence_score,
          compound_active, categories, created_asof, updated_asof
        ) VALUES (?, ?, 'active', ?, ?, ?, 1, ?, ?, ?)`
      ).run(
        alertId,
        zone_id,
        alertRisk.risk_score,
        alertRisk.risk_level,
        conf.confidence_score,
        JSON.stringify(alertCategories),
        asOfIso,
        asOfIso
      );

      const insertEvidence = db.prepare(
        `INSERT INTO alert_evidence (
          alert_id, event_id, category, contribution, peak_contribution,
          state, is_late, added_asof, resolved_asof
        ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, NULL)`
      );

      for (const cond of alertConditions) {
        const contribNow = alertContribByEventId.get(cond.event_id) ?? 0;
        insertEvidence.run(
          alertId,
          cond.event_id,
          cond.category,
          contribNow,
          contribNow,
          cond.is_late ? 1 : 0,
          asOfIso
        );
      }

      const newSummary = {
        status: 'active',
        risk_score: alertRisk.risk_score,
        risk_level: alertRisk.risk_level,
        confidence_score: conf.confidence_score,
        compound_active: true,
        categories: alertCategories,
      };

      db.prepare(
        `INSERT INTO alert_history (
          alert_id, action, previous, new, note, at_asof, created_at
        ) VALUES (?, 'created', NULL, ?, NULL, ?, ?)`
      ).run(alertId, JSON.stringify(newSummary), asOfIso, nowIso);

      return;
    }

    // Reconcile existing open alert in place
    const existingEvidence = db
      .prepare(
        `SELECT ae.*, e.timestamp AS event_timestamp, e.machine_id, e.signal_type
         FROM alert_evidence ae
         JOIN events e ON e.event_id = ae.event_id
         WHERE ae.alert_id = ?`
      )
      .all(openAlert.alert_id);

    const existingByEventId = new Map(existingEvidence.map((ev) => [ev.event_id, ev]));
    const activeByEventId = new Map(alertConditions.map((c) => [c.event_id, c]));
    const activeByMachineSignal = new Map(
      alertConditions.map((c) => [`${c.machine_id}::${c.signal_type}`, c])
    );

    let evidenceChanged = false;

    const updateEvidence = db.prepare(
      `UPDATE alert_evidence
       SET contribution = ?, peak_contribution = ?, state = ?, is_late = ?, resolved_asof = ?
       WHERE alert_id = ? AND event_id = ?`
    );

    for (const ev of existingEvidence) {
      const activeCond = activeByEventId.get(ev.event_id);
      let nextState;
      let nextContrib;
      let nextPeak;
      let nextIsLate;
      let nextResolvedAsof;

      if (activeCond) {
        nextState = 'active';
        nextContrib = alertContribByEventId.get(ev.event_id) ?? 0;
        nextPeak = Math.max(ev.peak_contribution, nextContrib);
        nextIsLate = activeCond.is_late ? 1 : 0;
        nextResolvedAsof = null;
      } else {
        nextContrib = 0;
        nextPeak = ev.peak_contribution;
        nextIsLate = ev.is_late;
        if (ev.state === 'resolved' || ev.state === 'superseded') {
          nextState = ev.state;
          nextResolvedAsof = ev.resolved_asof;
        } else {
          const evTsMs = Date.parse(ev.event_timestamp);
          const inWindow = evTsMs >= asOfMs - windowMs && evTsMs <= asOfMs;
          if (!inWindow) {
            nextState = 'expired';
          } else if (activeByMachineSignal.has(`${ev.machine_id}::${ev.signal_type}`)) {
            nextState = 'superseded';
          } else {
            nextState = 'resolved';
          }
          nextResolvedAsof = ev.resolved_asof ?? asOfIso;
        }
      }

      if (
        nextState !== ev.state ||
        nextContrib !== ev.contribution ||
        nextPeak !== ev.peak_contribution ||
        nextIsLate !== ev.is_late ||
        nextResolvedAsof !== ev.resolved_asof
      ) {
        updateEvidence.run(
          nextContrib,
          nextPeak,
          nextState,
          nextIsLate,
          nextResolvedAsof,
          openAlert.alert_id,
          ev.event_id
        );
        evidenceChanged = true;
      }
    }

    const insertEvidence = db.prepare(
      `INSERT INTO alert_evidence (
        alert_id, event_id, category, contribution, peak_contribution,
        state, is_late, added_asof, resolved_asof
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, NULL)`
    );

    for (const cond of alertConditions) {
      if (!existingByEventId.has(cond.event_id)) {
        const contribNow = alertContribByEventId.get(cond.event_id) ?? 0;
        insertEvidence.run(
          openAlert.alert_id,
          cond.event_id,
          cond.category,
          contribNow,
          contribNow,
          cond.is_late ? 1 : 0,
          asOfIso
        );
        evidenceChanged = true;
      }
    }

    const prevSummary = {
      status: openAlert.status,
      risk_score: openAlert.risk_score,
      risk_level: openAlert.risk_level,
      confidence_score: openAlert.confidence_score,
      compound_active: Boolean(openAlert.compound_active),
      categories: JSON.parse(openAlert.categories),
    };

    const nextSummary = {
      status: openAlert.status,
      risk_score: alertRisk.risk_score,
      risk_level: alertRisk.risk_level,
      confidence_score: conf.confidence_score,
      compound_active: alertRisk.compound,
      categories: alertCategories,
    };

    const summaryChanged = JSON.stringify(prevSummary) !== JSON.stringify(nextSummary);

    if (summaryChanged || evidenceChanged) {
      db.prepare(
        `UPDATE alerts
         SET risk_score = ?, risk_level = ?, confidence_score = ?,
             compound_active = ?, categories = ?, updated_asof = ?
         WHERE alert_id = ?`
      ).run(
        alertRisk.risk_score,
        alertRisk.risk_level,
        conf.confidence_score,
        alertRisk.compound ? 1 : 0,
        JSON.stringify(alertCategories),
        asOfIso,
        openAlert.alert_id
      );

      db.prepare(
        `INSERT INTO alert_history (
          alert_id, action, previous, new, note, at_asof, created_at
        ) VALUES (?, 'score_updated', ?, ?, NULL, ?, ?)`
      ).run(
        openAlert.alert_id,
        JSON.stringify(prevSummary),
        JSON.stringify(nextSummary),
        asOfIso,
        nowIso
      );
    }
  })();

  return assembleZoneState(zone_id, pipeline);
}

export const evaluateHooks = {
  evaluateZone,
};

export function evaluateAllZones(db, asOf, { evaluateZoneFn = evaluateHooks.evaluateZone } = {}) {
  const resolvedAsOf = asOf === undefined ? getWatermarkFromDb(db) : asOf;
  return Object.keys(ZONES).map((zoneId) => evaluateZoneFn(db, zoneId, resolvedAsOf));
}
