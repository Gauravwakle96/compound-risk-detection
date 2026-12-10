import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BASELINE_MAX_SAMPLES,
  BASELINE_SEED_COUNT,
  SIGNALS,
} from '../../shared/catalog.js';
import { openDb } from '../src/db/db.js';
import {
  appendIfNormal,
  computeStats,
  getBaseline,
  seedSamples,
} from '../src/engine/baseline.js';
import { classify } from '../src/engine/readingState.js';

describe('baseline and readingState engine', () => {
  let db;

  beforeEach(() => {
    db = openDb(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('seeds 30 deterministic samples with median = typical and MAD = 0.5 * spread', () => {
    const samples = seedSamples(SIGNALS.vibration);
    expect(samples).toHaveLength(BASELINE_SEED_COUNT);
    const stats = computeStats(samples);
    expect(stats.median).toBe(SIGNALS.vibration.typical);
    expect(stats.mad).toBe(0.5 * SIGNALS.vibration.spread);
  });

  it('lazily seeds numeric baselines and never creates baseline rows for flags', () => {
    const first = getBaseline(db, 'MCH_A01', SIGNALS.vibration);
    expect(first.samples).toHaveLength(30);

    const rows = db.prepare('SELECT * FROM baselines').all();
    expect(rows).toHaveLength(1);

    const flagBaseline = getBaseline(db, 'MCH_A01', SIGNALS.maintenance_overdue);
    expect(flagBaseline).toBeNull();
    expect(db.prepare('SELECT * FROM baselines').all()).toHaveLength(1);
  });

  it('keeps at most 50 samples in baseline and only appends normal readings', () => {
    getBaseline(db, 'MCH_A01', SIGNALS.vibration);

    // Non-normal readings are ignored
    expect(appendIfNormal(db, 'MCH_A01', SIGNALS.vibration, 9.2, 'anomaly')).toBeNull();
    expect(appendIfNormal(db, 'MCH_A01', SIGNALS.vibration, 4.9, 'watch')).toBeNull();
    expect(appendIfNormal(db, 'MCH_A01', SIGNALS.vibration, null, 'missing')).toBeNull();
    expect(getBaseline(db, 'MCH_A01', SIGNALS.vibration).samples).toHaveLength(30);

    // Append 25 normal readings -> 30 + 25 = 55, capped at 50 (oldest 5 dropped)
    for (let i = 0; i < 25; i += 1) {
      appendIfNormal(db, 'MCH_A01', SIGNALS.vibration, 3.6 + i * 0.001, 'normal');
    }
    const updated = getBaseline(db, 'MCH_A01', SIGNALS.vibration);
    expect(updated.samples).toHaveLength(BASELINE_MAX_SAMPLES);
    expect(updated.samples[updated.samples.length - 1]).toBeCloseTo(3.624, 6);
  });

  it('classifies vibration 9.2 -> anomaly (z ≈ 15.4)', () => {
    const baseline = getBaseline(db, 'MCH_A01', SIGNALS.vibration);
    const res = classify({ signal: SIGNALS.vibration, value: 9.2, stats: baseline });
    console.log('case vibration 9.2:', res);
    expect(res.state).toBe('anomaly');
    expect(Math.abs(res.z - 15.4)).toBeLessThanOrEqual(0.1);
  });

  it('classifies motor_current 28 -> watch (z ≈ 3.6, inside range)', () => {
    const baseline = getBaseline(db, 'MCH_A01', SIGNALS.motor_current);
    const res = classify({ signal: SIGNALS.motor_current, value: 28, stats: baseline });
    console.log('case motor_current 28:', res);
    expect(res.state).toBe('watch');
    expect(Math.abs(res.z - 3.6)).toBeLessThanOrEqual(0.1);
  });

  it('classifies worker_count 24 -> watch', () => {
    const baseline = getBaseline(db, 'MCH_A01', SIGNALS.worker_count);
    const res = classify({ signal: SIGNALS.worker_count, value: 24, stats: baseline });
    console.log('case worker_count 24:', res);
    expect(res.state).toBe('watch');
    expect(res.z).toBeCloseTo(4.05, 2);
  });

  it('classifies ambient_temperature 39 -> normal', () => {
    const baseline = getBaseline(db, 'MCH_A01', SIGNALS.ambient_temperature);
    const res = classify({ signal: SIGNALS.ambient_temperature, value: 39, stats: baseline });
    console.log('case ambient 39:', res);
    expect(res.state).toBe('normal');
    expect(res.z).toBeCloseTo(3.04, 2);
  });

  it('classifies vibration 5.2 -> anomaly', () => {
    const baseline = getBaseline(db, 'MCH_A01', SIGNALS.vibration);
    const res = classify({ signal: SIGNALS.vibration, value: 5.2, stats: baseline });
    console.log('case vibration 5.2:', res);
    expect(res.state).toBe('anomaly');
    expect(res.z).toBeCloseTo(4.59, 2);
  });

  it('classifies an outside-range value with an explicit wide-spread history -> watch', () => {
    const wideSamples = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const stats = computeStats(wideSamples); // median = 5, mad = 2
    const res = classify({ signal: SIGNALS.vibration, value: 5.5, stats });
    console.log('case outside-range wide-spread vibration 5.5:', res);
    expect(res.state).toBe('watch');
    expect(Math.abs(res.z)).toBeLessThan(3.5);
  });

  it('classifies flag 1 -> anomaly, 0 -> normal (expected 0)', () => {
    const anom = classify({ signal: SIGNALS.maintenance_overdue, value: 1, stats: null });
    const norm = classify({ signal: SIGNALS.maintenance_overdue, value: 0, stats: null });
    console.log('case flag maintenance_overdue 1 / 0:', { anom, norm });
    expect(anom).toEqual({ state: 'anomaly', z: null });
    expect(norm).toEqual({ state: 'normal', z: null });
  });

  it('uses 0.5 * spread fallback when MAD = 0', () => {
    const flatSamples = [3.5, 3.5, 3.5, 3.5, 3.5];
    const stats = computeStats(flatSamples);
    expect(stats.mad).toBe(0);
    const res = classify({ signal: SIGNALS.vibration, value: 9.2, stats });
    console.log('case MAD=0 fallback vibration 9.2:', res);
    expect(res.state).toBe('anomaly');
    expect(Math.abs(res.z - 15.4)).toBeLessThanOrEqual(0.1);
  });

  it('classifies null value as missing with z null', () => {
    const res = classify({ signal: SIGNALS.vibration, value: null, stats: null });
    expect(res).toEqual({ state: 'missing', z: null });
  });
});
