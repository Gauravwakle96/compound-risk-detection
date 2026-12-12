import assert from 'node:assert/strict';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

async function jsonReq(path, opts = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const body = await res.json();
  return { status: res.status, body };
}

async function run() {
  console.log(`Verifying live Compound Risk Monitor at ${BASE_URL}`);

  // 0. Health check
  const health = await jsonReq('/api/health');
  assert.equal(health.status, 200, 'GET /api/health must return 200');
  assert.deepEqual(health.body, { ok: true });
  console.log('Health check OK');

  // Ensure default 30-min window before scenario checks
  const cfgReset = await jsonReq('/api/config', {
    method: 'PUT',
    body: JSON.stringify({ window_minutes: 30 }),
  });
  assert.equal(cfgReset.status, 200);

  // Scenario 1: separate_zones
  const s1Start = await jsonReq('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'separate_zones' }),
  });
  assert.equal(s1Start.status, 200);
  for (let i = 0; i < 3; i++) {
    const step = await jsonReq('/api/simulator/step', {
      method: 'POST',
      body: JSON.stringify({ scenario: 'separate_zones', index: i }),
    });
    assert.equal(step.status, 200);
  }
  let state = (await jsonReq('/api/state')).body;
  assert.equal(state.alerts.length, 0);
  assert.deepEqual(
    state.zones.map((z) => [z.risk_score, z.risk_level, z.compound_active, z.conditions.length]),
    [
      [30, 'low', false, 1],
      [25, 'low', false, 1],
      [30, 'low', false, 1],
    ]
  );
  console.log('Scenario 1 OK: 0 alerts, 3 isolated zones (30/25/30)');

  // Scenario 2: combined_zone
  await jsonReq('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'combined_zone' }),
  });
  const s2_0 = await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'combined_zone', index: 0 }),
  });
  assert.equal(s2_0.status, 200);
  assert.equal(s2_0.body.alerts_changed.type, 'none');

  const s2_1 = await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'combined_zone', index: 1 }),
  });
  assert.equal(s2_1.status, 200);
  assert.equal(s2_1.body.alerts_changed.type, 'created');
  assert.equal(s2_1.body.zone_state.risk_score, 70);
  assert.equal(s2_1.body.zone_state.risk_level, 'high');
  assert.equal(s2_1.body.zone_state.confidence_score, 75);

  const s2_2 = await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'combined_zone', index: 2 }),
  });
  assert.equal(s2_2.status, 200);
  assert.equal(s2_2.body.alerts_changed.type, 'updated');
  assert.equal(s2_2.body.alerts_changed.alert_id, s2_1.body.alerts_changed.alert_id);
  assert.equal(s2_2.body.zone_state.risk_score, 100);
  assert.equal(s2_2.body.zone_state.risk_level, 'critical');
  assert.equal(s2_2.body.zone_state.confidence_score, 100);
  console.log(`Scenario 2 OK: ${s2_1.body.alerts_changed.alert_id} (70/75 -> 100/100)`);

  // Scenario 3: condition_resolved + 5-min window check
  await jsonReq('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'condition_resolved' }),
  });
  for (let i = 0; i < 4; i++) {
    const step = await jsonReq('/api/simulator/step', {
      method: 'POST',
      body: JSON.stringify({ scenario: 'condition_resolved', index: i }),
    });
    assert.equal(step.status, 200);
  }
  state = (await jsonReq('/api/state')).body;
  assert.equal(state.alerts.length, 1);
  const s3AlertId = state.alerts[0].alert_id;
  let detail = (await jsonReq(`/api/alerts/${s3AlertId}`)).body;
  assert.equal(detail.risk_score, 70);
  assert.equal(detail.risk_level, 'high');
  assert.equal(detail.confidence_score, 100);
  assert.equal(
    detail.evidence.find((e) => e.signal_type === 'ambient_temperature')?.state,
    'resolved'
  );

  const cfg5 = await jsonReq('/api/config', {
    method: 'PUT',
    body: JSON.stringify({ window_minutes: 5 }),
  });
  assert.equal(cfg5.status, 200);
  detail = (await jsonReq(`/api/alerts/${s3AlertId}`)).body;
  assert.equal(detail.compound_active, false);
  assert.equal(detail.evidence.find((e) => e.signal_type === 'vibration')?.state, 'expired');
  assert.equal(
    detail.evidence.find((e) => e.signal_type === 'maintenance_overdue')?.state,
    'expired'
  );
  await jsonReq('/api/config', {
    method: 'PUT',
    body: JSON.stringify({ window_minutes: 30 }),
  });
  console.log('Scenario 3 + 5m window OK: resolved -> expired & compound_active=false');

  // Scenario 4: benign_activity
  await jsonReq('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'benign_activity' }),
  });
  for (let i = 0; i < 4; i++) {
    const step = await jsonReq('/api/simulator/step', {
      method: 'POST',
      body: JSON.stringify({ scenario: 'benign_activity', index: i }),
    });
    assert.equal(step.status, 200);
  }
  state = (await jsonReq('/api/state')).body;
  assert.equal(state.alerts.length, 0);
  assert.equal(state.zones[0].conditions.length, 0);
  assert.equal(state.zones[0].watch.length, 2);
  console.log('Scenario 4 OK: 0 alerts, 0 anomalies, 2 watch readings');

  // Scenario 5: stale_and_degraded
  await jsonReq('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'stale_and_degraded' }),
  });
  for (let i = 0; i < 3; i++) {
    const step = await jsonReq('/api/simulator/step', {
      method: 'POST',
      body: JSON.stringify({ scenario: 'stale_and_degraded', index: i }),
    });
    assert.equal(step.status, 200);
  }
  state = (await jsonReq('/api/state')).body;
  assert.equal(state.alerts.length, 1);
  const s5Alert = state.alerts[0];
  assert.equal(s5Alert.zone_id, 'ZONE_B');
  assert.equal(s5Alert.risk_score, 70);
  assert.equal(s5Alert.risk_level, 'high');
  assert.equal(s5Alert.confidence_score, 75);
  const s5Detail = (await jsonReq(`/api/alerts/${s5Alert.alert_id}`)).body;
  assert.equal(
    s5Detail.confidence_factors.find((f) => f.category === 'environmental')?.status,
    'stale'
  );
  assert.equal(
    s5Detail.confidence_factors.find((f) => f.category === 'equipment')?.status,
    'degraded'
  );
  console.log('Scenario 5 OK: ZONE_B 70/75, environmental stale, equipment degraded');

  // Scenario 6: late_and_duplicate + Lifecycle
  await jsonReq('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'late_and_duplicate' }),
  });
  await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'late_and_duplicate', index: 0 }),
  });
  const s6_1 = await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'late_and_duplicate', index: 1 }),
  });
  assert.equal(s6_1.status, 200);
  assert.equal(s6_1.body.zone_state.risk_score, 75);
  assert.equal(s6_1.body.zone_state.confidence_score, 75);

  const s6_2 = await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'late_and_duplicate', index: 2 }),
  });
  assert.equal(s6_2.status, 200);
  assert.equal(s6_2.body.outcome, 'late');
  assert.equal(s6_2.body.alerts_changed.alert_id, s6_1.body.alerts_changed.alert_id);
  assert.equal(s6_2.body.zone_state.risk_score, 100);
  assert.equal(s6_2.body.zone_state.risk_level, 'critical');
  assert.equal(s6_2.body.zone_state.confidence_score, 100);

  const s6_3 = await jsonReq('/api/simulator/step', {
    method: 'POST',
    body: JSON.stringify({ scenario: 'late_and_duplicate', index: 3 }),
  });
  assert.equal(s6_3.status, 409);
  assert.equal(s6_3.body.outcome, 'duplicate');

  state = (await jsonReq('/api/state')).body;
  assert.deepEqual(state.ingest, { accepted: 3, duplicate: 1, late: 1, invalid: 0 });

  const s6AlertId = state.alerts[0].alert_id;
  for (const nextStatus of ['acknowledged', 'investigating', 'closed']) {
    const patch = await jsonReq(`/api/alerts/${s6AlertId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, note: `verify_e2e -> ${nextStatus}` }),
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.status, nextStatus);
  }

  const manual = await jsonReq('/api/events', {
    method: 'POST',
    body: JSON.stringify({
      timestamp: state.as_of,
      zone_id: 'ZONE_C',
      machine_id: 'MCH_C01',
      signal_type: 'ambient_temperature',
      value: 30,
      data_quality: 'good',
      source: 'manual',
    }),
  });
  assert.equal(manual.status, 201);
  const afterUnrelated = (await jsonReq('/api/state')).body;
  assert.equal(afterUnrelated.alerts.filter((a) => a.status !== 'closed').length, 0);
  console.log('Scenario 6 + Lifecycle + Unrelated manual event OK');

  // Deep link SPA + missing alert 404 check
  const spaRes = await fetch(`${BASE_URL}/incidents/${s6AlertId}`);
  const spaHtml = await spaRes.text();
  assert.equal(spaRes.status, 200);
  assert.ok(spaHtml.includes('<div id="root">'), 'SPA route must serve index.html');

  const missingAlert = await jsonReq('/api/alerts/alt_00000000');
  assert.equal(missingAlert.status, 404);
  assert.equal(missingAlert.body.error.code, 'NOT_FOUND');
  console.log('SPA deep link + 404 NOT_FOUND OK');

  console.log('ALL LIVE E2E CHECKS PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
