import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIGNALS } from '../../shared/catalog.js';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db/db.js';
import { getBaseline } from '../src/engine/baseline.js';
import { getWatermark, ingestEvent } from '../src/services/ingest.js';

describe('event ingest service and POST /api/events', () => {
  let db;
  let app;
  let onAcceptedSpy;

  beforeEach(() => {
    db = openDb(':memory:');
    onAcceptedSpy = vi.fn(() => null);
    app = createApp({ db, onAccepted: onAcceptedSpy });
  });

  afterEach(() => {
    db.close();
  });

  it('does not pollute baseline when vibration 9.2 is ingested five times', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post('/api/events')
        .send({
          timestamp: `2026-12-10T09:0${i}:00Z`,
          zone_id: 'ZONE_A',
          machine_id: 'MCH_A01',
          signal_type: 'vibration',
          value: 9.2,
          source: 'simulator',
        });
      expect(res.status).toBe(201);
      expect(res.body.reading_state).toBe('anomaly');
      expect(res.body.event.z_score).toBeCloseTo(15.38, 2);
      expect(res.body.event.is_late).toBe(false);
    }

    const baseline = getBaseline(db, 'MCH_A01', SIGNALS.vibration);
    expect(baseline.samples).toHaveLength(30);
    expect(baseline.median).toBe(SIGNALS.vibration.typical);
    expect(onAcceptedSpy).toHaveBeenCalledTimes(5);
  });

  it('rejects duplicates with 409 (using epoch-ms comparison) and stores nothing', async () => {
    const first = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:00:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'vibration',
        value: 9.2,
        source: 'simulator',
      });
    expect(first.status).toBe(201);

    // Same instant expressed with +00:00 offset (R2 epoch-ms normalization)
    const dup = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:00:00.000+00:00',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'vibration',
        value: 9.2,
        source: 'simulator',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_EVENT');

    const eventCount = db.prepare('SELECT COUNT(*) AS cnt FROM events').get().cnt;
    expect(eventCount).toBe(1);

    const dupLogs = db
      .prepare("SELECT COUNT(*) AS cnt FROM ingest_log WHERE outcome = 'duplicate'")
      .get().cnt;
    expect(dupLogs).toBe(1);
  });

  it('treats same machine/signal/timestamp with null value twice as duplicate', async () => {
    const payload = {
      timestamp: '2026-12-10T09:00:00Z',
      zone_id: 'ZONE_A',
      machine_id: 'MCH_A01',
      signal_type: 'vibration',
      value: null,
      data_quality: 'missing',
      source: 'simulator',
    };

    const first = await request(app).post('/api/events').send(payload);
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/events').send(payload);
    expect(second.status).toBe(409);
    expect(db.prepare('SELECT COUNT(*) AS cnt FROM events').get().cnt).toBe(1);
  });

  it('stores null value with data_quality missing as reading_state missing and never anomalous', async () => {
    const res = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:00:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'vibration',
        value: null,
        data_quality: 'missing',
        source: 'manual',
      });

    expect(res.status).toBe(201);
    expect(res.body.reading_state).toBe('missing');
    expect(res.body.event.reading_state).toBe('missing');
    expect(res.body.event.z_score).toBeNull();
    expect(res.body.event.value).toBeNull();

    const row = db.prepare('SELECT * FROM events WHERE event_id = ?').get(res.body.event.event_id);
    expect(row.reading_state).toBe('missing');
    expect(row.z_score).toBeNull();
    expect(db.prepare('SELECT COUNT(*) AS cnt FROM baselines').get().cnt).toBe(0);
  });

  it('rejects machine not in zone with 422 and logs outcome invalid', async () => {
    const res = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:00:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_B01',
        signal_type: 'vibration',
        value: 3.5,
        source: 'manual',
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(db.prepare('SELECT COUNT(*) AS cnt FROM events').get().cnt).toBe(0);

    const invalidLogs = db
      .prepare("SELECT COUNT(*) AS cnt FROM ingest_log WHERE outcome = 'invalid'")
      .get().cnt;
    expect(invalidLogs).toBe(1);
  });

  it('accepts environmental signal from the zone second machine with 201 (R3)', async () => {
    const res = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:00:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A02',
        signal_type: 'ambient_temperature',
        value: 39,
        source: 'simulator',
      });

    expect(res.status).toBe(201);
    expect(res.body.reading_state).toBe('normal');
    expect(res.body.event.machine_id).toBe('MCH_A02');
    expect(res.body.event.category).toBe('environmental');
  });

  it('detects late events against watermark - 60s and updates watermark = max timestamp', async () => {
    await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:05:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'vibration',
        value: 3.5,
      });

    expect(getWatermark(db)).toBe('2026-12-10T09:05:00.000Z');

    // Within 60s tolerance (09:04:15 is 45s behind 09:05:00) -> NOT late
    const onTimeRes = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:04:15Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'pressure',
        value: 6.0,
      });
    expect(onTimeRes.status).toBe(201);
    expect(onTimeRes.body.event.is_late).toBe(false);

    // Beyond 60s tolerance (09:02:00 is 180s behind 09:05:00) -> LATE
    const lateRes = await request(app)
      .post('/api/events')
      .send({
        timestamp: '2026-12-10T09:02:00Z',
        zone_id: 'ZONE_A',
        machine_id: 'MCH_A01',
        signal_type: 'maintenance_overdue',
        value: 1,
      });
    expect(lateRes.status).toBe(201);
    expect(lateRes.body.event.is_late).toBe(true);

    const lateRow = db
      .prepare('SELECT is_late FROM events WHERE event_id = ?')
      .get(lateRes.body.event.event_id);
    expect(lateRow.is_late).toBe(1);

    const lateLogCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM ingest_log WHERE outcome = 'late'")
      .get().cnt;
    expect(lateLogCount).toBe(1);

    // Watermark remains max timestamp (09:05:00.000Z)
    expect(getWatermark(db)).toBe('2026-12-10T09:05:00.000Z');

    // Newer event advances watermark
    const newer = ingestEvent(db, {
      timestamp: '2026-12-10T09:10:00Z',
      zone_id: 'ZONE_B',
      machine_id: 'MCH_B01',
      signal_type: 'ambient_temperature',
      value: 30,
    });
    expect(newer.status).toBe(201);
    expect(getWatermark(db)).toBe('2026-12-10T09:10:00.000Z');
  });

  it('auto-creates missing DB directory when opening file-backed SQLite DB', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-db-test-'));
    const nestedDbPath = path.join(tmpRoot, 'nested', 'dir', 'app.db');
    let fileDb = null;

    try {
      expect(fs.existsSync(path.dirname(nestedDbPath))).toBe(false);
      fileDb = openDb(nestedDbPath);
      expect(fs.existsSync(nestedDbPath)).toBe(true);
      const tables = fileDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((r) => r.name);
      expect(tables).toEqual(
        expect.arrayContaining([
          'events',
          'baselines',
          'alerts',
          'alert_evidence',
          'alert_history',
          'ingest_log',
          'app_state',
        ])
      );
    } finally {
      if (fileDb) fileDb.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
