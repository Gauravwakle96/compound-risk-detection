import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import scenarios from '../../shared/scenarios.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { openDb, resetData } from '../src/db/db.js';
import { buildZoneState } from '../src/services/evaluate.js';
import { getIngestCounts, getWatermark, ingestEvent } from '../src/services/ingest.js';

const BASE_MS = Date.parse('2026-12-10T09:00:00.000Z');

function buildPayload(steps, step) {
  const src = typeof step.dup_of === 'number' ? steps[step.dup_of] : step;
  return {
    timestamp: new Date(BASE_MS + src.t * 1000).toISOString(),
    zone_id: src.zone_id,
    machine_id: src.machine_id,
    signal_type: src.signal_type,
    value: src.value,
    data_quality: src.data_quality ?? 'good',
    source: 'simulator',
  };
}

function getAlertDetails(db, alertId) {
  const alert = db.prepare('SELECT * FROM alerts WHERE alert_id = ?').get(alertId);
  const evidence = db
    .prepare(
      `SELECT ae.*, e.category, e.signal_type, e.machine_id
       FROM alert_evidence ae
       JOIN events e ON e.event_id = ae.event_id
       WHERE ae.alert_id = ?
       ORDER BY ae.added_asof ASC, e.signal_type ASC`
    )
    .all(alertId);
  const history = db
    .prepare('SELECT * FROM alert_history WHERE alert_id = ? ORDER BY id ASC')
    .all(alertId)
    .map((h) => ({
      ...h,
      previous: h.previous ? JSON.parse(h.previous) : null,
      new: h.new ? JSON.parse(h.new) : null,
    }));
  return { alert, evidence, history };
}

function runScenario(db, scenarioName) {
  const scenario = scenarios.find((s) => s.name === scenarioName);
  expect(scenario).toBeDefined();

  const stepResults = [];
  for (let i = 0; i < scenario.steps.length; i += 1) {
    const payload = buildPayload(scenario.steps, scenario.steps[i]);
    const res = ingestEvent(db, payload);
    const asOf = getWatermark(db);
    const zoneState = buildZoneState(db, payload.zone_id, asOf);
    const alerts = db.prepare('SELECT * FROM alerts ORDER BY created_asof ASC').all();
    const details = alerts.map((a) => getAlertDetails(db, a.alert_id));

    stepResults.push({
      stepIndex: i,
      ingestStatus: res.status,
      readingState: res.ok ? res.body.reading_state : null,
      zoneState,
      alerts,
      details,
      ingestCounts: getIngestCounts(db),
      asOf,
    });
  }
  return stepResults;
}

const CHECKPOINTS = [
  {
    scenario: 'separate_zones',
    step: 2,
    assert(snap, db) {
      expect(snap.alerts).toHaveLength(0);
      const asOf = snap.asOf;
      const zA = buildZoneState(db, 'ZONE_A', asOf);
      const zB = buildZoneState(db, 'ZONE_B', asOf);
      const zC = buildZoneState(db, 'ZONE_C', asOf);
      expect(zA.conditions).toHaveLength(1);
      expect(zB.conditions).toHaveLength(1);
      expect(zC.conditions).toHaveLength(1);
      expect(zA.compound_active).toBe(false);
      expect(zB.compound_active).toBe(false);
      expect(zC.compound_active).toBe(false);
      expect(zA.risk_score).toBe(30);
      expect(zB.risk_score).toBe(25);
      expect(zC.risk_score).toBe(30);
      expect(zA.confidence_score).toBe(50);
      expect(zB.confidence_score).toBe(50);
      expect(zC.confidence_score).toBe(50);
    },
  },
  {
    scenario: 'combined_zone',
    step: 0,
    assert(snap) {
      expect(snap.alerts).toHaveLength(0);
      expect(snap.zoneState.compound_active).toBe(false);
    },
  },
  {
    scenario: 'combined_zone',
    step: 1,
    assert(snap) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.zone_id).toBe('ZONE_A');
      expect(alert.risk_score).toBe(70);
      expect(alert.risk_level).toBe('high');
      expect(alert.confidence_score).toBe(75);
      expect(alert.compound_active).toBe(1);
      expect(snap.details[0].history).toHaveLength(1);
      expect(snap.details[0].history[0].action).toBe('created');
      expect(snap.details[0].history[0].new.status).toBe('active');
    },
  },
  {
    scenario: 'combined_zone',
    step: 2,
    assert(snap, _db, allSnaps) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.alert_id).toBe(allSnaps[1].alerts[0].alert_id);
      expect(alert.risk_score).toBe(100);
      expect(alert.risk_level).toBe('critical');
      expect(alert.confidence_score).toBe(100);
      expect(alert.compound_active).toBe(1);
      const { evidence, history } = snap.details[0];
      expect(evidence).toHaveLength(3);
      expect(evidence.every((e) => e.state === 'active')).toBe(true);
      expect(history.map((h) => h.action)).toEqual(['created', 'score_updated']);
      expect(history[1].previous).toEqual({
        status: 'active',
        risk_score: 70,
        risk_level: 'high',
        confidence_score: 75,
        compound_active: true,
        categories: ['equipment', 'activity'],
      });
      expect(history[1].new).toEqual({
        status: 'active',
        risk_score: 100,
        risk_level: 'critical',
        confidence_score: 100,
        compound_active: true,
        categories: ['equipment', 'activity', 'environmental'],
      });
    },
  },
  {
    scenario: 'condition_resolved',
    step: 2,
    assert(snap) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.risk_score).toBe(100);
      expect(alert.risk_level).toBe('critical');
      expect(alert.confidence_score).toBe(100);
      expect(snap.details[0].evidence).toHaveLength(3);
    },
  },
  {
    scenario: 'condition_resolved',
    step: 3,
    assert(snap, _db, allSnaps) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.alert_id).toBe(allSnaps[2].alerts[0].alert_id);
      expect(alert.risk_score).toBe(70);
      expect(alert.risk_level).toBe('high');
      expect(alert.confidence_score).toBe(100);
      expect(alert.compound_active).toBe(1);

      const { evidence, history } = snap.details[0];
      const env = evidence.find((e) => e.category === 'environmental');
      expect(env.state).toBe('resolved');
      expect(env.contribution).toBe(0);
      expect(env.peak_contribution).toBe(30);

      expect(history.map((h) => h.action)).toEqual(['created', 'score_updated', 'score_updated']);
      expect(history[2].previous.status).toBe('active');
      expect(history[2].new.status).toBe('active');
      expect(history[2].new.risk_score).toBe(70);
    },
  },
  {
    scenario: 'benign_activity',
    step: 3,
    assert(snap) {
      expect(snap.alerts).toHaveLength(0);
      expect(snap.zoneState.conditions).toHaveLength(0);
      expect(snap.zoneState.watch).toHaveLength(2);
      const watchSignals = snap.zoneState.watch.map((w) => w.signal_type).sort();
      expect(watchSignals).toEqual(['motor_current', 'worker_count']);
    },
  },
  {
    scenario: 'stale_and_degraded',
    step: 2,
    assert(snap) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.zone_id).toBe('ZONE_B');
      expect(alert.risk_score).toBe(70);
      expect(alert.risk_level).toBe('high');
      expect(alert.confidence_score).toBe(75);
      expect(snap.zoneState.feeds.environmental.status).toBe('stale');
      expect(snap.zoneState.feeds.equipment.status).toBe('degraded');
      expect(snap.zoneState.feeds.activity.status).toBe('ok');
    },
  },
  {
    scenario: 'late_and_duplicate',
    step: 1,
    assert(snap) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.zone_id).toBe('ZONE_A');
      expect(alert.risk_score).toBe(75);
      expect(alert.risk_level).toBe('high');
      expect(alert.confidence_score).toBe(75);
    },
  },
  {
    scenario: 'late_and_duplicate',
    step: 2,
    assert(snap, _db, allSnaps) {
      expect(snap.alerts).toHaveLength(1);
      const alert = snap.alerts[0];
      expect(alert.alert_id).toBe(allSnaps[1].alerts[0].alert_id);
      expect(alert.risk_score).toBe(100);
      expect(alert.risk_level).toBe('critical');
      expect(alert.confidence_score).toBe(100);
      const maint = snap.details[0].evidence.find((e) => e.signal_type === 'maintenance_overdue');
      expect(maint.is_late).toBe(1);
    },
  },
  {
    scenario: 'late_and_duplicate',
    step: 3,
    assert(snap, db, allSnaps) {
      expect(snap.ingestStatus).toBe(409);
      expect(snap.alerts[0].alert_id).toBe(allSnaps[2].alerts[0].alert_id);
      expect(snap.alerts[0].risk_score).toBe(100);
      expect(snap.ingestCounts).toEqual({
        accepted: 3,
        duplicate: 1,
        late: 1,
        invalid: 0,
      });
      expect(
        db.prepare("SELECT COUNT(*) AS cnt FROM ingest_log WHERE outcome = 'duplicate'").get().cnt
      ).toBe(1);
      expect(
        db.prepare("SELECT COUNT(*) AS cnt FROM ingest_log WHERE outcome = 'late'").get().cnt
      ).toBe(1);
    },
  },
];

describe('scenarios table-driven integration tests (a) & double-run determinism (d)', () => {
  let db;

  beforeEach(() => {
    db = openDb(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it.each(CHECKPOINTS)(
    'scenario $scenario step $step matches SPEC §6 checkpoint',
    ({ scenario, step, assert }) => {
      const snaps = runScenario(db, scenario);
      assert(snaps[step], db, snaps);
    }
  );

  it.each(scenarios.map((s) => [s.name]))(
    'runs scenario %s twice with resetData in between and produces identical deterministic results (d)',
    (scenarioName) => {
      const normalize = (snaps) =>
        snaps.map((s) => ({
          ingestStatus: s.ingestStatus,
          readingState: s.readingState,
          asOf: s.asOf,
          ingestCounts: s.ingestCounts,
          zoneState: {
            ...s.zoneState,
            conditions: s.zoneState.conditions.map(({ event_id: _eid, ...rest }) => rest),
            watch: s.zoneState.watch.map(({ event_id: _eid, ...rest }) => rest),
          },
          alerts: s.alerts.map(({ alert_id: _aid, ...rest }) => rest),
          details: s.details.map((d) => ({
            evidence: d.evidence.map(({ alert_id: _aid, event_id: _eid, ...rest }) => rest),
            history: d.history.map(({ id: _id, alert_id: _aid, created_at: _ca, ...rest }) => rest),
          })),
        }));

      const run1 = normalize(runScenario(db, scenarioName));
      resetData(db);
      const run2 = normalize(runScenario(db, scenarioName));

      expect(run2).toEqual(run1);
    }
  );

  it('POST /api/events returns zone_state evaluated via default onAccepted wiring', async () => {
    const app = createApp({ db });
    const res = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:00:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'vibration',
        value: 9.2,
        source: 'simulator',
      });

    expect(res.status).toBe(201);
    expect(res.body.zone_state).toBeDefined();
    expect(res.body.zone_state.zone_id).toBe('ZONE_A');
    expect(res.body.zone_state.risk_score).toBe(30);
    expect(res.body.zone_state.compound_active).toBe(false);
    expect(res.body.zone_state.conditions).toHaveLength(1);
  });
});
