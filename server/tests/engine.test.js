import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import playbook from '../../shared/playbook.json' with { type: 'json' };
import { CATEGORIES, DEFAULT_WINDOW_MINUTES, SIGNALS, ZONES } from '../../shared/catalog.js';
import { openDb, resetData } from '../src/db/db.js';
import { activeConditions } from '../src/engine/conditions.js';
import { scoreConfidence } from '../src/engine/confidence.js';
import { explain } from '../src/engine/explain.js';
import { recommend } from '../src/engine/recommend.js';
import { correlate, scoreRisk, severityFactor } from '../src/engine/risk.js';
import { buildZoneState, evaluateAllZones, evaluateZone, setWindowMinutes } from '../src/services/evaluate.js';
import { ingestEvent } from '../src/services/ingest.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_DIR = path.resolve(__dirname, '../src/engine');
const BASE_MS = Date.parse('2026-12-10T09:00:00.000Z');
const iso = (offsetSec) => new Date(BASE_MS + offsetSec * 1000).toISOString();

describe('pure engine determinism & no-clock rule (c)', () => {
  it('has no Date.now, new Date(, or performance.now in server/src/engine', () => {
    const files = fs.readdirSync(ENGINE_DIR).filter((f) => f.endsWith('.js'));
    expect(files.length).toBeGreaterThanOrEqual(5);

    const forbidden = [/Date\.now/, /new\s+Date\s*\(/, /performance\.now/];
    for (const file of files) {
      const content = fs.readFileSync(path.join(ENGINE_DIR, file), 'utf8');
      for (const pattern of forbidden) {
        expect(content, `${file} must not match ${pattern}`).not.toMatch(pattern);
      }
    }
  });
});

describe('pure engine unit tests (b)', () => {
  it('computes severityFactor saturation: |z| 3.5 -> 0.6, 6 -> 1.0, >6 -> 1.0, flag -> 1.0', () => {
    expect(severityFactor({ signal_type: 'vibration', z_score: 3.5 })).toBeCloseTo(0.6, 6);
    expect(severityFactor({ signal_type: 'vibration', z_score: -3.5 })).toBeCloseTo(0.6, 6);
    expect(severityFactor({ signal_type: 'vibration', z_score: 6 })).toBeCloseTo(1.0, 6);
    expect(severityFactor({ signal_type: 'vibration', z_score: 15.38 })).toBeCloseTo(1.0, 6);
    expect(severityFactor({ signal_type: 'maintenance_overdue', z_score: null })).toBe(1.0);
  });

  it('lands a marginal two-category case (|z|=3.5) in the medium band', () => {
    const conditions = [
      {
        event_id: 'evt_00000001',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'equipment',
        signal_type: 'vibration',
        value: 5.05,
        z_score: 3.5,
        timestamp: iso(0),
        reading_state: 'anomaly',
      },
      {
        event_id: 'evt_00000002',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'activity',
        signal_type: 'worker_count',
        value: 25.1,
        z_score: 3.5,
        timestamp: iso(30),
        reading_state: 'anomaly',
      },
    ];

    const correlated = correlate(conditions);
    expect(correlated).toHaveLength(2);
    const risk = scoreRisk(correlated);
    // round(30*0.6)=18 + round(25*0.6)=15 + bonus 15 = 48 (medium: 40-59)
    expect(risk.compound).toBe(true);
    expect(risk.risk_score).toBe(48);
    expect(risk.risk_level).toBe('medium');
  });

  it('keeps strongest condition per category (highest f, then newest)', () => {
    const conditions = [
      {
        event_id: 'evt_eq_old_hi',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'equipment',
        signal_type: 'vibration',
        z_score: 6.5,
        timestamp: iso(0),
        reading_state: 'anomaly',
      },
      {
        event_id: 'evt_eq_new_lo',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A02',
        category: 'equipment',
        signal_type: 'pressure',
        z_score: 3.5,
        timestamp: iso(100),
        reading_state: 'anomaly',
      },
      {
        event_id: 'evt_eq_new_tie',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'equipment',
        signal_type: 'motor_current',
        z_score: 7.0,
        timestamp: iso(120),
        reading_state: 'anomaly',
      },
    ];

    const correlated = correlate(conditions);
    expect(correlated).toHaveLength(1);
    expect(correlated[0].event_id).toBe('evt_eq_new_tie');
  });

  it('resolves a condition on a later normal reading and expires evidence leaving the window', () => {
    const events = [
      {
        event_id: 'evt_1',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'equipment',
        signal_type: 'vibration',
        value: 9.2,
        unit: SIGNALS.vibration.unit,
        baseline_min: SIGNALS.vibration.min,
        baseline_max: SIGNALS.vibration.max,
        z_score: 15.38,
        timestamp: iso(0),
        created_at: iso(0),
        reading_state: 'anomaly',
        data_quality: 'good',
      },
      {
        event_id: 'evt_2',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'environmental',
        signal_type: 'ambient_temperature',
        value: 88,
        unit: SIGNALS.ambient_temperature.unit,
        baseline_min: SIGNALS.ambient_temperature.min,
        baseline_max: SIGNALS.ambient_temperature.max,
        z_score: 19.56,
        timestamp: iso(60),
        created_at: iso(60),
        reading_state: 'anomaly',
        data_quality: 'good',
      },
      {
        event_id: 'evt_3',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'environmental',
        signal_type: 'ambient_temperature',
        value: 32,
        unit: SIGNALS.ambient_temperature.unit,
        baseline_min: SIGNALS.ambient_temperature.min,
        baseline_max: SIGNALS.ambient_temperature.max,
        z_score: 0.67,
        timestamp: iso(120),
        created_at: iso(120),
        reading_state: 'normal',
        data_quality: 'good',
      },
    ];

    // At +120s with 30m window: ambient_temperature resolved, only vibration active
    const activeAt120 = activeConditions(events, { asOf: iso(120), windowMs: 30 * 60 * 1000 });
    expect(activeAt120.map((c) => c.event_id)).toEqual(['evt_1']);

    // At +1860s (31 min) with 30m window: evt_1 left the window
    const activeAt1860 = activeConditions(events, { asOf: iso(1860), windowMs: 30 * 60 * 1000 });
    expect(activeAt1860).toHaveLength(0);
  });

  it('scores confidence: floor 20, stale+degraded stacks to -25 with status stale, missing event stays missing even if old, never changes risk', () => {
    // 1) Stale + degraded stack to -25 with status 'stale' and reasons ['stale', 'degraded']
    const asOf = iso(1000);
    const events1 = [
      {
        event_id: 'evt_eq',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'equipment',
        signal_type: 'vibration',
        value: 3.5,
        timestamp: iso(0), // age 1000s > 600s -> stale
        created_at: iso(0),
        data_quality: 'degraded',
        reading_state: 'normal',
      },
      {
        event_id: 'evt_act',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'activity',
        signal_type: 'worker_count',
        value: 12,
        timestamp: iso(900), // age 100s -> ok
        created_at: iso(900),
        data_quality: 'good',
        reading_state: 'normal',
      },
      {
        event_id: 'evt_env',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        category: 'environmental',
        signal_type: 'ambient_temperature',
        value: null,
        timestamp: iso(100), // age 900s > 600s AND data_quality missing -> MUST be 'missing' (not stale)
        created_at: iso(100),
        data_quality: 'missing',
        reading_state: 'missing',
      },
    ];

    const conf = scoreConfidence(events1, { asOf, windowMs: 30 * 60 * 1000 });
    expect(conf.confidence_factors).toHaveLength(3);

    const eq = conf.confidence_factors.find((f) => f.category === 'equipment');
    expect(eq.status).toBe('stale');
    expect(eq.penalty).toBe(-25);
    expect(eq.reasons).toEqual(['stale', 'degraded']);
    expect(eq.detail).toContain('1000s ago');

    const env = conf.confidence_factors.find((f) => f.category === 'environmental');
    expect(env.status).toBe('missing');
    expect(env.penalty).toBe(-25);
    expect(env.reasons).toEqual(['missing']);

    const act = conf.confidence_factors.find((f) => f.category === 'activity');
    expect(act.status).toBe('ok');
    expect(act.penalty).toBe(0);
    expect(act.reasons).toEqual([]);
    expect(act.detail).toMatch(/100s ago \(within 600s threshold\)/);

    expect(conf.confidence_score).toBe(50);

    // 2) Floor 20 enforcement when penalties exceed 80
    const floorConf = scoreConfidence(
      events1.filter((e) => e.category !== 'activity'),
      {
        asOf,
        windowMs: 30 * 60 * 1000,
        categories: ['equipment', 'activity', 'environmental', 'extra_test_cat'],
      }
    );
    expect(floorConf.confidence_score).toBe(20);

    // 3) Missing / stale feed lowers confidence, never risk
    const riskGood = scoreRisk([
      {
        event_id: 'e1',
        category: 'equipment',
        signal_type: 'vibration',
        z_score: 10,
        timestamp: iso(0),
      },
      {
        event_id: 'e2',
        category: 'activity',
        signal_type: 'maintenance_overdue',
        z_score: null,
        timestamp: iso(0),
      },
    ]);
    expect(riskGood.risk_score).toBe(70);
  });

  it('orders recommend() by matched signal count desc then playbook order, dedupes steps, falls back to generic, returns null when empty', () => {
    expect(recommend([], playbook)).toBeNull();

    // vibration + maintenance_overdue + ambient_temperature matches 3-signal rule first, then 2-signal rule
    const rec3 = recommend(
      [
        { signal_type: 'vibration' },
        { signal_type: 'maintenance_overdue' },
        { signal_type: 'ambient_temperature' },
      ],
      playbook
    );
    expect(rec3.label).toBe(playbook.label);
    expect(rec3.matched_rules.map((r) => r.id)).toEqual([
      'vibration_maintenance_ambient',
      'vibration_maintenance',
    ]);
    // Steps are deduped (2 shared steps + 1 from 3-signal + 1 unique from 2-signal = 4)
    expect(new Set(rec3.steps).size).toBe(rec3.steps.length);
    expect(rec3.steps).toHaveLength(4);

    // Unmatched pair falls back to generic
    const recFallback = recommend(
      [{ signal_type: 'vibration' }, { signal_type: 'ambient_temperature' }],
      playbook
    );
    expect(recFallback.matched_rules.map((r) => r.id)).toEqual(['generic']);
    expect(recFallback.steps.length).toBeGreaterThan(0);
  });

  it('generates explanation without causal claims and lists non-ok feeds in limits', () => {
    const exp = explain({
      zone_id: 'ZONE_A',
      conditions: [
        { category: 'equipment', signal_type: 'vibration', machine_id: 'MCH_A01', value: 9.2 },
        { category: 'activity', signal_type: 'maintenance_overdue', machine_id: 'MCH_A01', value: 1 },
      ],
      confidence_factors: [
        { category: 'equipment', status: 'ok', penalty: 0, reasons: [], detail: 'Latest event 60s ago (within 600s threshold)' },
        { category: 'activity', status: 'degraded', penalty: -10, reasons: ['degraded'], detail: 'Latest event 10s ago (data_quality degraded)' },
        { category: 'environmental', status: 'missing', penalty: -25, reasons: ['missing'], detail: 'No events received' },
      ],
      windowMinutes: DEFAULT_WINDOW_MINUTES,
    });

    expect(exp.text).toContain('co-occurred');
    expect(exp.text).toContain('ZONE_A');
    expect(exp.text).not.toMatch(/\bcaused\b/i);
    expect(exp.text).not.toMatch(/will fail/i);
    expect(exp.parts).toHaveLength(2);
    expect(exp.limits).toHaveLength(2);
  });
});

describe('evaluateZone & buildZoneState DB integration tests (b)', () => {
  let db;

  beforeEach(() => {
    db = openDb(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('produces R5 ZoneState for all 3 zones on an empty store', () => {
    const states = evaluateAllZones(db);
    expect(states).toHaveLength(3);
    for (const zoneId of Object.keys(ZONES)) {
      const z = states.find((s) => s.zone_id === zoneId);
      expect(z).toBeDefined();
      expect(z.name).toBe(ZONES[zoneId].name);
      expect(z.compound_active).toBe(false);
      expect(z.risk_score).toBe(0);
      expect(z.risk_level).toBe('low');
      expect(z.confidence_score).toBeNull();
      expect(z.conditions).toEqual([]);
      expect(z.watch).toEqual([]);
      for (const cat of CATEGORIES) {
        expect(z.feeds[cat]).toEqual({
          status: 'missing',
          reasons: ['missing'],
          age_s: null,
          last_event_at: null,
        });
      }
    }
  });

  it('never combines anomalies across zones', () => {
    ingestEvent(db, { timestamp: iso(0), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'vibration', value: 9.2 });
    ingestEvent(db, { timestamp: iso(60), zone_id: 'ZONE_B', machine_id: 'MCH_B01', signal_type: 'maintenance_overdue', value: 1 });
    ingestEvent(db, { timestamp: iso(120), zone_id: 'ZONE_C', machine_id: 'MCH_C01', signal_type: 'ambient_temperature', value: 72 });

    expect(db.prepare('SELECT COUNT(*) AS cnt FROM alerts').get().cnt).toBe(0);
    expect(buildZoneState(db, 'ZONE_A', iso(120)).compound_active).toBe(false);
    expect(buildZoneState(db, 'ZONE_B', iso(120)).compound_active).toBe(false);
    expect(buildZoneState(db, 'ZONE_C', iso(120)).compound_active).toBe(false);
  });

  it('is idempotent: evaluating twice writes no extra history', () => {
    ingestEvent(db, { timestamp: iso(0), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'vibration', value: 9.2 });
    ingestEvent(db, { timestamp: iso(60), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'maintenance_overdue', value: 1 });

    const beforeCount = db.prepare('SELECT COUNT(*) AS cnt FROM alert_history').get().cnt;
    expect(beforeCount).toBe(1);

    evaluateZone(db, 'ZONE_A', iso(60));
    evaluateZone(db, 'ZONE_A', iso(60));

    const afterCount = db.prepare('SELECT COUNT(*) AS cnt FROM alert_history').get().cnt;
    expect(afterCount).toBe(1);
  });

  it('keeps an open alert open with compound_active=false when dropping below 2 categories, and treats closed alerts as terminal', () => {
    // Trigger compound alert
    ingestEvent(db, { timestamp: iso(0), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'vibration', value: 9.2 });
    ingestEvent(db, { timestamp: iso(60), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'maintenance_overdue', value: 1 });

    const alert1 = db.prepare('SELECT * FROM alerts WHERE zone_id = ?').get('ZONE_A');
    expect(alert1.status).toBe('active');
    expect(alert1.compound_active).toBe(1);

    // Resolve maintenance_overdue -> drops to 1 category (equipment 30)
    ingestEvent(db, { timestamp: iso(120), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'maintenance_overdue', value: 0 });

    const afterDrop = db.prepare('SELECT * FROM alerts WHERE alert_id = ?').get(alert1.alert_id);
    expect(afterDrop.status).toBe('active'); // stays open!
    expect(afterDrop.compound_active).toBe(0);
    expect(afterDrop.risk_score).toBe(30);
    expect(afterDrop.risk_level).toBe('low');

    // Close alert manually -> terminal
    db.prepare("UPDATE alerts SET status = 'closed' WHERE alert_id = ?").run(alert1.alert_id);

    // New compound afterwards creates a NEW alert
    ingestEvent(db, { timestamp: iso(180), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'ambient_temperature', value: 88 });
    const alerts = db.prepare('SELECT * FROM alerts WHERE zone_id = ? ORDER BY created_asof ASC').all('ZONE_A');
    expect(alerts).toHaveLength(2);
    expect(alerts[0].alert_id).toBe(alert1.alert_id);
    expect(alerts[0].status).toBe('closed');
    expect(alerts[1].alert_id).not.toBe(alert1.alert_id);
    expect(alerts[1].status).toBe('active');
    expect(alerts[1].compound_active).toBe(1);
  });

  it('window 30 -> 5 min on scenario-3 end state expires equipment + activity evidence and keeps alert open', () => {
    // Scenario 3 steps at t=0, 90, 180, 480
    ingestEvent(db, { timestamp: iso(0), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'vibration', value: 9.2 });
    ingestEvent(db, { timestamp: iso(90), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'maintenance_overdue', value: 1 });
    ingestEvent(db, { timestamp: iso(180), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'ambient_temperature', value: 88 });
    ingestEvent(db, { timestamp: iso(480), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'ambient_temperature', value: 38 });

    const alertBefore = db.prepare('SELECT * FROM alerts WHERE zone_id = ?').get('ZONE_A');
    expect(alertBefore.risk_score).toBe(70);
    expect(alertBefore.compound_active).toBe(1);

    setWindowMinutes(db, 5);
    evaluateAllZones(db);

    const alertAfter = db.prepare('SELECT * FROM alerts WHERE alert_id = ?').get(alertBefore.alert_id);
    expect(alertAfter.status).toBe('active'); // stays open
    expect(alertAfter.compound_active).toBe(0);
    expect(alertAfter.risk_score).toBe(0);

    const evRows = db
      .prepare(
        `SELECT ae.*, e.category, e.signal_type
         FROM alert_evidence ae
         JOIN events e ON e.event_id = ae.event_id
         WHERE ae.alert_id = ?`
      )
      .all(alertBefore.alert_id);

    const eq = evRows.find((r) => r.category === 'equipment');
    const act = evRows.find((r) => r.category === 'activity');
    const env = evRows.find((r) => r.category === 'environmental');

    expect(eq.state).toBe('expired');
    expect(eq.contribution).toBe(0);
    expect(eq.peak_contribution).toBe(30);

    expect(act.state).toBe('expired');
    expect(act.contribution).toBe(0);
    expect(act.peak_contribution).toBe(25);

    expect(env.state).toBe('resolved');
    expect(env.contribution).toBe(0);
    expect(env.peak_contribution).toBe(30);
  });

  it('resetData(db) clears every table including app_state and baselines reseed lazily', () => {
    setWindowMinutes(db, 10);
    ingestEvent(db, { timestamp: iso(0), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'vibration', value: 9.2 });
    ingestEvent(db, { timestamp: iso(60), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'maintenance_overdue', value: 1 });

    resetData(db);

    for (const table of ['events', 'baselines', 'alerts', 'alert_evidence', 'alert_history', 'ingest_log', 'app_state']) {
      expect(db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get().cnt).toBe(0);
    }

    // Lazy reseed on next ingest
    const res = ingestEvent(db, { timestamp: iso(0), zone_id: 'ZONE_A', machine_id: 'MCH_A01', signal_type: 'vibration', value: 9.2 });
    expect(res.status).toBe(201);
    expect(db.prepare('SELECT COUNT(*) AS cnt FROM baselines').get().cnt).toBe(1);
  });
});
