import { SIGNALS, Z_THRESHOLD } from '../../../shared/catalog.js';
import { computeStats } from './baseline.js';

function resolveSignal(signal) {
  const def = typeof signal === 'string' ? SIGNALS[signal] : signal;
  if (!def) {
    throw new Error(`Unknown signal: ${String(signal)}`);
  }
  return def;
}

function round2(num) {
  const rounded = Math.round(num * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function extractStats(stats, def) {
  if (Array.isArray(stats)) {
    return computeStats(stats);
  }
  if (stats && Array.isArray(stats.samples) && (stats.median === undefined || stats.mad === undefined)) {
    return computeStats(stats.samples);
  }
  if (stats && typeof stats.median === 'number') {
    return {
      median: stats.median,
      mad: stats.mad,
    };
  }
  return {
    median: def.typical,
    mad: 0.5 * def.spread,
  };
}

/**
 * Pure reading state classifier per SPEC §5.2 & R1.
 * Must be computed BEFORE appending normal readings to the baseline.
 */
export function classify({ signal, value, stats }) {
  const def = resolveSignal(signal);

  if (value === null || value === undefined) {
    return { state: 'missing', z: null };
  }

  if (def.kind === 'flag') {
    const state = value !== def.expected ? 'anomaly' : 'normal';
    return { state, z: null };
  }

  const { median, mad } = extractStats(stats, def);
  const effectiveMad = mad === 0 || mad === null || mad === undefined ? 0.5 * def.spread : mad;
  const rawZ = (0.6745 * (value - median)) / effectiveMad;
  const outside = value < def.min || value > def.max;
  const highZ = Math.abs(rawZ) >= Z_THRESHOLD;

  let state = 'normal';
  if (outside && highZ) {
    state = 'anomaly';
  } else if (outside || highZ) {
    state = 'watch';
  }

  return {
    state,
    z: round2(rawZ),
  };
}
