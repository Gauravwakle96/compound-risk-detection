import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import scenarios from '../../shared/scenarios.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { openDb } from '../src/db/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, '../../docs/fixtures');
const stateCombinedFixture = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'state.combined_zone.json'), 'utf8')
);
const alertCombinedFixture = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'alert.combined_zone.json'), 'utf8')
);

function collectKeyShape(val, prefix = '$') {
  const paths = new Set();
  if (val === null || typeof val !== 'object') {
    return paths;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      if (item !== null && typeof item === 'object') {
        for (const p of collectKeyShape(item, `${prefix}[]`)) {
          paths.add(p);
        }
      }
    }
    return paths;
  }
  for (const key of Object.keys(val)) {
    const p = `${prefix}.${key}`;
    paths.add(p);
    for (const child of collectKeyShape(val[key], p)) {
      paths.add(child);
    }
  }
  return paths;
}

async function driveScenario(app, scenarioName, stopAfterStep = Infinity) {
  const scenario = scenarios.find((s) => s.name === scenarioName);
  expect(scenario).toBeDefined();

  const startRes = await request(app)
    .post('/api/simulator/start')
    .send({ scenario: scenarioName });
  expect(startRes.status).toBe(200);

  const steps = [];
  const limit = Math.min(scenario.steps.length - 1, stopAfterStep);
  for (let i = 0; i <= limit; i += 1) {
    const stepRes = await request(app)
      .post('/api/simulator/step')
      .send({ scenario: scenarioName, index: i });
    const stateRes = await request(app).get('/api/state');
    expect(stateRes.status).toBe(200);

    let alertDetail = null;
    if (stateRes.body.alerts.length > 0) {
      const detailRes = await request(app).get(
        `/api/alerts/${stateRes.body.alerts[0].alert_id}`
      );
      expect(detailRes.status).toBe(200);
      alertDetail = detailRes.body;
    }

    steps.push({
      stepRes,
      state: stateRes.body,
      alertDetail,
    });
  }

  return { startRes, steps };
}

describe('HTTP API routes (state, alerts, config, simulator, reset, SPA fallback)', () => {
  let db;
  let app;
  const origEnableReset = process.env.ENABLE_RESET;

  beforeEach(() => {
    db = openDb(':memory:');
    app = createApp({ db });
    delete process.env.ENABLE_RESET;
  });

  afterEach(() => {
    db.close();
    if (origEnableReset === undefined) {
      delete process.env.ENABLE_RESET;
    } else {
      process.env.ENABLE_RESET = origEnableReset;
    }
  });

  describe('(f) Empty DB GET /api/state', () => {
    it('returns as_of null, 3 zones with missing feeds and null confidence, empty alerts/recent_events', async () => {
      const res = await request(app).get('/api/state');
      expect(res.status).toBe(200);
      expect(res.body.as_of).toBeNull();
      expect(res.body.simulated).toBe(true);
      expect(res.body.config).toEqual({ window_minutes: 30 });
      expect(res.body.zones).toHaveLength(3);
      for (const z of res.body.zones) {
        expect(z.confidence_score).toBeNull();
        expect(z.risk_score).toBe(0);
        expect(z.risk_level).toBe('low');
        expect(z.compound_active).toBe(false);
        expect(z.conditions).toEqual([]);
        expect(z.watch).toEqual([]);
        for (const cat of ['equipment', 'activity', 'environmental']) {
          expect(z.feeds[cat]).toEqual({
            status: 'missing',
            reasons: ['missing'],
            age_s: null,
            last_event_at: null,
          });
        }
      }
      expect(res.body.alerts).toEqual([]);
      expect(res.body.recent_events).toEqual([]);
      expect(res.body.ingest).toEqual({
        accepted: 0,
        duplicate: 0,
        late: 0,
        invalid: 0,
      });
    });
  });

  describe('(a) Drive every scenario through /api/simulator/start and /step at SPEC §6 checkpoints', () => {
    it('scenario 1 (separate_zones): 0 alerts, 3 isolated anomalies, compound = false', async () => {
      const { steps } = await driveScenario(app, 'separate_zones');
      const { state } = steps[2];
      expect(state.alerts).toHaveLength(0);
      expect(state.recent_events).toHaveLength(3);
      for (const z of state.zones) {
        expect(z.compound_active).toBe(false);
        expect(z.conditions).toHaveLength(1);
        expect(z.confidence_score).toBe(50);
      }
      expect(state.zones.find((z) => z.zone_id === 'ZONE_A').risk_score).toBe(30);
      expect(state.zones.find((z) => z.zone_id === 'ZONE_B').risk_score).toBe(25);
      expect(state.zones.find((z) => z.zone_id === 'ZONE_C').risk_score).toBe(30);
    });

    it('scenario 2 (combined_zone): checkpoints at step 0, 1, 2', async () => {
      const { steps } = await driveScenario(app, 'combined_zone');

      expect(steps[0].stepRes.status).toBe(200);
      expect(steps[0].stepRes.body.outcome).toBe('accepted');
      expect(steps[0].stepRes.body.alerts_changed.type).toBe('none');
      expect(steps[0].state.alerts).toHaveLength(0);

      expect(steps[1].stepRes.body.alerts_changed.type).toBe('created');
      expect(steps[1].state.alerts).toHaveLength(1);
      const alertId1 = steps[1].state.alerts[0].alert_id;
      expect(steps[1].state.alerts[0]).toMatchObject({
        zone_id: 'ZONE_A',
        risk_score: 70,
        risk_level: 'high',
        confidence_score: 75,
        compound_active: true,
      });

      expect(steps[2].stepRes.body.alerts_changed).toMatchObject({
        type: 'updated',
        alert_id: alertId1,
        risk_old: 70,
        risk_new: 100,
      });
      expect(steps[2].state.alerts).toHaveLength(1);
      expect(steps[2].state.alerts[0].alert_id).toBe(alertId1);
      expect(steps[2].state.alerts[0]).toMatchObject({
        risk_score: 100,
        risk_level: 'critical',
        confidence_score: 100,
        compound_active: true,
      });
      expect(steps[2].alertDetail.evidence).toHaveLength(3);
      expect(steps[2].alertDetail.history.map((h) => h.action)).toEqual([
        'created',
        'score_updated',
      ]);
    });

    it('scenario 3 (condition_resolved): checkpoints at step 2 and step 3', async () => {
      const { steps } = await driveScenario(app, 'condition_resolved');
      const alertId2 = steps[2].state.alerts[0].alert_id;
      expect(steps[2].state.alerts[0].risk_score).toBe(100);

      expect(steps[3].state.alerts).toHaveLength(1);
      expect(steps[3].state.alerts[0].alert_id).toBe(alertId2);
      expect(steps[3].state.alerts[0]).toMatchObject({
        risk_score: 70,
        risk_level: 'high',
        confidence_score: 100,
        compound_active: true,
      });
      const envEv = steps[3].alertDetail.evidence.find(
        (e) => e.category === 'environmental'
      );
      expect(envEv).toMatchObject({
        state: 'resolved',
        contribution: 0,
        peak_contribution: 30,
      });
      expect(steps[3].alertDetail.history.map((h) => h.action)).toEqual([
        'created',
        'score_updated',
        'score_updated',
      ]);
    });

    it('scenario 4 (benign_activity): 0 alerts, 0 anomalies, 2 watch readings', async () => {
      const { steps } = await driveScenario(app, 'benign_activity');
      const { state } = steps[3];
      expect(state.alerts).toHaveLength(0);
      const zoneA = state.zones.find((z) => z.zone_id === 'ZONE_A');
      expect(zoneA.conditions).toHaveLength(0);
      expect(zoneA.watch).toHaveLength(2);
      expect(zoneA.watch.map((w) => w.signal_type).sort()).toEqual([
        'motor_current',
        'worker_count',
      ]);
    });

    it('scenario 5 (stale_and_degraded): 1 alert ZONE_B, risk 70 high, confidence 75', async () => {
      const { steps } = await driveScenario(app, 'stale_and_degraded');
      const { state, alertDetail } = steps[2];
      expect(state.alerts).toHaveLength(1);
      expect(state.alerts[0]).toMatchObject({
        zone_id: 'ZONE_B',
        risk_score: 70,
        risk_level: 'high',
        confidence_score: 75,
      });
      const zoneB = state.zones.find((z) => z.zone_id === 'ZONE_B');
      expect(zoneB.feeds.environmental.status).toBe('stale');
      expect(zoneB.feeds.equipment.status).toBe('degraded');
      expect(alertDetail.explanation.limits.length).toBeGreaterThanOrEqual(2);
    });

    it('scenario 6 (late_and_duplicate): checkpoints at step 1, step 2 (late), step 3 (409 duplicate)', async () => {
      const { steps } = await driveScenario(app, 'late_and_duplicate');

      expect(steps[1].state.alerts).toHaveLength(1);
      const alertId = steps[1].state.alerts[0].alert_id;
      expect(steps[1].state.alerts[0]).toMatchObject({
        zone_id: 'ZONE_A',
        risk_score: 75,
        risk_level: 'high',
        confidence_score: 75,
      });

      expect(steps[2].stepRes.status).toBe(200);
      expect(steps[2].stepRes.body.outcome).toBe('late');
      expect(steps[2].state.alerts[0].alert_id).toBe(alertId);
      expect(steps[2].state.alerts[0]).toMatchObject({
        risk_score: 100,
        risk_level: 'critical',
        confidence_score: 100,
      });
      const maintEv = steps[2].alertDetail.evidence.find(
        (e) => e.signal_type === 'maintenance_overdue'
      );
      expect(maintEv.is_late).toBe(true);

      expect(steps[3].stepRes.status).toBe(409);
      expect(steps[3].stepRes.body.outcome).toBe('duplicate');
      expect(steps[3].stepRes.body.alerts_changed.type).toBe('none');
      expect(steps[3].state.alerts[0].alert_id).toBe(alertId);
      expect(steps[3].state.alerts[0].risk_score).toBe(100);
      expect(steps[3].state.ingest).toEqual({
        accepted: 3,
        duplicate: 1,
        late: 1,
        invalid: 0,
      });
    });
  });

  describe('(b) Alert lifecycle & (g) Concurrent duplicate transition', () => {
    it('supports all valid transitions, rejects invalid with 409, closed is terminal, unknown -> 404, bad status -> 422', async () => {
      const { steps } = await driveScenario(app, 'combined_zone');
      const alertId = steps[2].state.alerts[0].alert_id;

      const unknownRes = await request(app).get('/api/alerts/alt_doesnotexist');
      expect(unknownRes.status).toBe(404);

      const unknownPatch = await request(app)
        .patch('/api/alerts/alt_doesnotexist/status')
        .send({ status: 'acknowledged' });
      expect(unknownPatch.status).toBe(404);

      const badStatus = await request(app)
        .patch(`/api/alerts/${alertId}/status`)
        .send({ status: 'bogus' });
      expect(badStatus.status).toBe(422);

      // active -> acknowledged
      const ackRes = await request(app)
        .patch(`/api/alerts/${alertId}/status`)
        .send({ status: 'acknowledged', note: 'Supervisor notified' });
      expect(ackRes.status).toBe(200);
      expect(ackRes.body.status).toBe('acknowledged');
      expect(ackRes.body.history.at(-1)).toMatchObject({
        action: 'status_changed',
        note: 'Supervisor notified',
      });
      expect(ackRes.body.history.at(-1).previous.status).toBe('active');
      expect(ackRes.body.history.at(-1).new.status).toBe('acknowledged');

      // acknowledged -> active is invalid (409)
      const backToActive = await request(app)
        .patch(`/api/alerts/${alertId}/status`)
        .send({ status: 'active' });
      expect(backToActive.status).toBe(409);

      // acknowledged -> investigating
      const invRes = await request(app)
        .patch(`/api/alerts/${alertId}/status`)
        .send({ status: 'investigating', note: 'Inspecting bearings' });
      expect(invRes.status).toBe(200);
      expect(invRes.body.status).toBe('investigating');

      // investigating -> acknowledged is invalid (409)
      const backToAck = await request(app)
        .patch(`/api/alerts/${alertId}/status`)
        .send({ status: 'acknowledged' });
      expect(backToAck.status).toBe(409);

      // investigating -> closed
      const closeRes = await request(app)
        .patch(`/api/alerts/${alertId}/status`)
        .send({ status: 'closed', note: 'Verified safe' });
      expect(closeRes.status).toBe(200);
      expect(closeRes.body.status).toBe('closed');

      // closed is terminal
      for (const nextStatus of ['active', 'acknowledged', 'investigating', 'closed']) {
        const res = await request(app)
          .patch(`/api/alerts/${alertId}/status`)
          .send({ status: nextStatus });
        expect(res.status).toBe(409);
      }
    });

    it('supports direct active -> investigating and active -> closed transitions', async () => {
      const s1 = await driveScenario(app, 'combined_zone');
      const id1 = s1.steps[2].state.alerts[0].alert_id;
      const r1 = await request(app)
        .patch(`/api/alerts/${id1}/status`)
        .send({ status: 'investigating' });
      expect(r1.status).toBe(200);

      const s2 = await driveScenario(app, 'combined_zone');
      const id2 = s2.steps[2].state.alerts[0].alert_id;
      const r2 = await request(app)
        .patch(`/api/alerts/${id2}/status`)
        .send({ status: 'closed' });
      expect(r2.status).toBe(200);

      // Also acknowledged -> closed
      const s3 = await driveScenario(app, 'combined_zone');
      const id3 = s3.steps[2].state.alerts[0].alert_id;
      await request(app).patch(`/api/alerts/${id3}/status`).send({ status: 'acknowledged' });
      const r3 = await request(app)
        .patch(`/api/alerts/${id3}/status`)
        .send({ status: 'closed' });
      expect(r3.status).toBe(200);
    });

    it('(g) PATCH twice quickly with the same transition: second returns 409, only one history row written', async () => {
      const { steps } = await driveScenario(app, 'combined_zone');
      const alertId = steps[2].state.alerts[0].alert_id;
      const beforeCount = steps[2].alertDetail.history.length;

      const [res1, res2] = await Promise.all([
        request(app)
          .patch(`/api/alerts/${alertId}/status`)
          .send({ status: 'acknowledged', note: 'First' }),
        request(app)
          .patch(`/api/alerts/${alertId}/status`)
          .send({ status: 'acknowledged', note: 'Second' }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const detailRes = await request(app).get(`/api/alerts/${alertId}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.history).toHaveLength(beforeCount + 1);
    });
  });

  describe('(c) Non-causal copy and recommendation label', () => {
    it('scenario 2 explanation contains co-occurred, never caused or will fail, and recommendations include label', async () => {
      const { steps } = await driveScenario(app, 'combined_zone');
      const { explanation, recommendations } = steps[2].alertDetail;

      expect(explanation.text.toLowerCase()).toContain('co-occurred');
      expect(explanation.text.toLowerCase()).not.toContain('caused');
      expect(explanation.text.toLowerCase()).not.toContain('will fail');
      expect(recommendations.label).toBe(
        'Illustrative playbook — not a certified safety procedure'
      );
    });
  });

  describe('(d) Shape test against docs/fixtures', () => {
    it('recursive key sets of GET /api/state and GET /api/alerts/:id match combined_zone fixtures', async () => {
      const { steps } = await driveScenario(app, 'combined_zone');
      const liveState = steps[2].state;
      const liveAlert = steps[2].alertDetail;

      expect(collectKeyShape(liveState)).toEqual(collectKeyShape(stateCombinedFixture));
      expect(collectKeyShape(liveAlert)).toEqual(collectKeyShape(alertCombinedFixture));
    });
  });

  describe('(e) Config routes', () => {
    it('GET /api/config, PUT window 5 on scenario 3 end state expires equipment/activity & keeps alert open, invalid -> 422', async () => {
      const getRes = await request(app).get('/api/config');
      expect(getRes.status).toBe(200);
      expect(getRes.body).toEqual({ window_minutes: 30 });

      const badRes = await request(app).put('/api/config').send({ window_minutes: 12 });
      expect(badRes.status).toBe(422);

      const { steps } = await driveScenario(app, 'condition_resolved');
      const alertId = steps[3].state.alerts[0].alert_id;

      const putRes = await request(app).put('/api/config').send({ window_minutes: 5 });
      expect(putRes.status).toBe(200);
      expect(putRes.body).toEqual({ window_minutes: 5 });

      const detailRes = await request(app).get(`/api/alerts/${alertId}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.status).toBe('active');
      expect(detailRes.body.compound_active).toBe(false);
      expect(detailRes.body.risk_score).toBe(0);
      expect(detailRes.body.recommendations).toBeNull();

      const equip = detailRes.body.evidence.find((e) => e.category === 'equipment');
      const act = detailRes.body.evidence.find((e) => e.category === 'activity');
      const env = detailRes.body.evidence.find((e) => e.category === 'environmental');
      expect(equip.state).toBe('expired');
      expect(act.state).toBe('expired');
      expect(env.state).toBe('resolved');
    });
  });

  describe('Simulator guards, reset, and SPA fallback', () => {
    it('GET /api/simulator/scenarios returns all 6 scenarios', async () => {
      const res = await request(app).get('/api/simulator/scenarios');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(6);
      expect(res.body[0]).toHaveProperty('name');
      expect(res.body[0]).toHaveProperty('title');
      expect(res.body[0]).toHaveProperty('description');
      expect(res.body[0]).toHaveProperty('steps');
    });

    it('POST /api/simulator/start guards unknown scenario with 404 and rounds base_time down to minute', async () => {
      const bad = await request(app)
        .post('/api/simulator/start')
        .send({ scenario: 'nonexistent' });
      expect(bad.status).toBe(404);

      const ok = await request(app)
        .post('/api/simulator/start')
        .send({ scenario: 'combined_zone' });
      expect(ok.status).toBe(200);
      expect(ok.body.base_time).toMatch(/T\d{2}:\d{2}:00\.000Z$/);
      expect(ok.body.steps).toHaveLength(3);
      expect(ok.body.steps[0].timestamp).toBe(ok.body.base_time);
    });

    it('POST /api/reset enforces ENABLE_RESET=true', async () => {
      const denied = await request(app).post('/api/reset');
      expect(denied.status).toBe(403);

      await driveScenario(app, 'combined_zone');
      process.env.ENABLE_RESET = 'true';
      const allowed = await request(app).post('/api/reset');
      expect(allowed.status).toBe(200);
      expect(allowed.body).toEqual({ ok: true });

      const stateAfter = await request(app).get('/api/state');
      expect(stateAfter.body.as_of).toBeNull();
      expect(stateAfter.body.alerts).toEqual([]);
    });

    it('GET non-/api path serves SPA fallback HTML and unknown /api path returns JSON 404', async () => {
      const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-dist-'));
      fs.writeFileSync(
        path.join(tmpDist, 'index.html'),
        '<!doctype html><html><body><div id="root"></div></body></html>'
      );
      const localDb = openDb(':memory:');
      const spaApp = createApp({ db: localDb, clientDistDir: tmpDist });

      try {
        const res = await request(spaApp).get('/incidents/alt_12345678');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/html/);

        const api404 = await request(spaApp).get('/api/does-not-exist');
        expect(api404.status).toBe(404);
        expect(api404.body).toEqual({
          error: {
            code: 'NOT_FOUND',
            message: expect.any(String),
          },
        });
      } finally {
        localDb.close();
        fs.rmSync(tmpDist, { recursive: true, force: true });
      }
    });

    it('when clientDistDir does not exist, GET / returns 404 without crashing', async () => {
      const missingDist = path.join(os.tmpdir(), `crm-missing-${Date.now()}`);
      const localDb = openDb(':memory:');
      const noDistApp = createApp({ db: localDb, clientDistDir: missingDist });

      try {
        const res = await request(noDistApp).get('/');
        expect(res.status).toBe(404);
      } finally {
        localDb.close();
      }
    });
  });
});
