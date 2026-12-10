import {
  BASELINE_MAX_SAMPLES,
  BASELINE_SEED_COUNT,
  BASELINE_SEED_PATTERN,
  SIGNALS,
} from '../../../shared/catalog.js';

function resolveSignal(signal) {
  const def = typeof signal === 'string' ? SIGNALS[signal] : signal;
  if (!def) {
    throw new Error(`Unknown signal: ${String(signal)}`);
  }
  return def;
}

export function median(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeStats(samples) {
  const med = median(samples);
  if (med === null) {
    return { median: null, mad: null };
  }
  const deviations = samples.map((x) => Math.abs(x - med));
  return {
    median: med,
    mad: median(deviations),
  };
}

export function seedSamples(signal) {
  const def = resolveSignal(signal);
  if (def.kind !== 'numeric') {
    return [];
  }
  const samples = [];
  for (let i = 0; i < BASELINE_SEED_COUNT; i += 1) {
    const factor = BASELINE_SEED_PATTERN[i % BASELINE_SEED_PATTERN.length];
    samples.push(def.typical + def.spread * factor);
  }
  return samples;
}

export function getBaseline(db, machineId, signal) {
  const def = resolveSignal(signal);
  if (def.kind !== 'numeric') {
    return null;
  }

  const row = db
    .prepare('SELECT samples FROM baselines WHERE machine_id = ? AND signal_type = ?')
    .get(machineId, def.signal_type);

  let samples;
  if (row) {
    samples = JSON.parse(row.samples);
  } else {
    samples = seedSamples(def);
    db.prepare('INSERT INTO baselines (machine_id, signal_type, samples) VALUES (?, ?, ?)').run(
      machineId,
      def.signal_type,
      JSON.stringify(samples)
    );
  }

  const stats = computeStats(samples);
  return {
    machine_id: machineId,
    signal_type: def.signal_type,
    samples,
    median: stats.median,
    mad: stats.mad,
  };
}

export function appendIfNormal(db, machineId, signal, value, readingState) {
  const def = resolveSignal(signal);
  if (readingState !== 'normal' || def.kind !== 'numeric') {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  const current = getBaseline(db, machineId, def);
  const nextSamples = [...current.samples, value].slice(-BASELINE_MAX_SAMPLES);

  db.prepare('UPDATE baselines SET samples = ? WHERE machine_id = ? AND signal_type = ?').run(
    JSON.stringify(nextSamples),
    machineId,
    def.signal_type
  );

  const stats = computeStats(nextSamples);
  return {
    machine_id: machineId,
    signal_type: def.signal_type,
    samples: nextSamples,
    median: stats.median,
    mad: stats.mad,
  };
}
