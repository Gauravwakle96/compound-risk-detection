import crypto from 'node:crypto';
import { LATE_AFTER_S, MACHINES, SIGNALS, ZONES } from '../../../shared/catalog.js';
import { appendIfNormal, getBaseline } from '../engine/baseline.js';
import { classify } from '../engine/readingState.js';
import { evaluateAllZones } from './evaluate.js';

const VALID_QUALITIES = new Set(['good', 'degraded', 'missing']);
const VALID_SOURCES = new Set(['simulator', 'manual']);
const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|([+-])(\d{2}):(\d{2}))$/i;

export function parseIsoTimestamp(raw) {
  if (typeof raw !== 'string') return null;
  const match = raw.match(ISO_TIMESTAMP_RE);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

export function getWatermark(db) {
  const row = db.prepare('SELECT MAX(timestamp) AS max_ts FROM events').get();
  return row?.max_ts ?? null;
}

export function getIngestCounts(db) {
  const rows = db.prepare('SELECT outcome, COUNT(*) AS cnt FROM ingest_log GROUP BY outcome').all();
  const counts = { accepted: 0, duplicate: 0, late: 0, invalid: 0 };
  for (const row of rows) {
    if (row.outcome in counts) {
      counts[row.outcome] = row.cnt;
    }
  }
  // Late events are also accepted into the events table (SPEC §3, §7a).
  counts.accepted += counts.late;
  return counts;
}

/**
 * Evaluate all zones at the current watermark after event acceptance;
 * return the ZoneState for the event's zone.
 */
export function defaultOnAccepted(event, { db } = {}) {
  if (!db || !event?.zone_id) {
    return null;
  }
  const zoneStates = evaluateAllZones(db, getWatermark(db));
  return zoneStates.find((z) => z.zone_id === event.zone_id) ?? null;
}

function logIngest(db, outcome, eventId, detail, createdAt) {
  db.prepare(
    'INSERT INTO ingest_log (outcome, event_id, detail, created_at) VALUES (?, ?, ?, ?)'
  ).run(outcome, eventId ?? null, detail ?? null, createdAt);
}

function validationError(message) {
  return {
    ok: false,
    status: 422,
    error: {
      code: 'VALIDATION_ERROR',
      message,
    },
  };
}

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { error: 'Request body must be a JSON object' };
  }

  const {
    timestamp,
    zone_id,
    machine_id,
    signal_type,
    value,
    data_quality,
    source,
    scenario_tag,
    event_id,
  } = payload;

  if (typeof zone_id !== 'string' || !ZONES[zone_id]) {
    return { error: `Unknown zone_id: ${String(zone_id)}` };
  }

  const machine = typeof machine_id === 'string' ? MACHINES[machine_id] : null;
  if (!machine) {
    return { error: `Unknown machine_id: ${String(machine_id)}` };
  }
  if (machine.zone_id !== zone_id) {
    return { error: `Machine ${machine_id} does not belong to zone ${zone_id}` };
  }

  const signalDef = typeof signal_type === 'string' ? SIGNALS[signal_type] : null;
  if (!signalDef) {
    return { error: `Unknown signal_type: ${String(signal_type)}` };
  }

  const timestampMs = parseIsoTimestamp(timestamp);
  if (timestampMs === null) {
    return { error: `Unparseable ISO UTC timestamp: ${String(timestamp)}` };
  }
  const normalizedTimestamp = new Date(timestampMs).toISOString();

  const resolvedQuality = data_quality === undefined ? 'good' : data_quality;
  if (typeof resolvedQuality !== 'string' || !VALID_QUALITIES.has(resolvedQuality)) {
    return { error: `Invalid data_quality: ${String(data_quality)}` };
  }

  const resolvedSource = source === undefined ? 'manual' : source;
  if (typeof resolvedSource !== 'string' || !VALID_SOURCES.has(resolvedSource)) {
    return { error: `Invalid source: ${String(source)}` };
  }

  let resolvedValue = value;
  if (resolvedQuality === 'missing') {
    if (value === undefined) {
      resolvedValue = null;
    } else if (value !== null) {
      return { error: 'value must be null when data_quality is missing' };
    }
  } else {
    if (value === null || value === undefined) {
      return { error: 'value may be null only when data_quality is missing' };
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { error: 'value must be a finite number' };
    }
    if (signalDef.kind === 'flag' && value !== 0 && value !== 1) {
      return { error: `Flag signal ${signal_type} requires value 0 or 1` };
    }
  }

  let resolvedScenarioTag = null;
  if (scenario_tag !== undefined && scenario_tag !== null) {
    if (typeof scenario_tag !== 'string') {
      return { error: 'scenario_tag must be a string if provided' };
    }
    resolvedScenarioTag = scenario_tag;
  }

  let resolvedEventId;
  if (event_id !== undefined && event_id !== null) {
    if (typeof event_id !== 'string' || event_id.trim() === '') {
      return { error: 'event_id must be a non-empty string if provided' };
    }
    resolvedEventId = event_id;
  } else {
    resolvedEventId = `evt_${crypto.randomBytes(4).toString('hex')}`;
  }

  return {
    data: {
      event_id: resolvedEventId,
      timestampMs,
      timestamp: normalizedTimestamp,
      zone_id,
      machine_id,
      signalDef,
      value: resolvedValue,
      data_quality: resolvedQuality,
      source: resolvedSource,
      scenario_tag: resolvedScenarioTag,
    },
  };
}

export function ingestEvent(db, payload, { onAccepted = defaultOnAccepted } = {}) {
  const nowIso = new Date().toISOString();
  const validated = validatePayload(payload);

  if (validated.error) {
    const clientEventId =
      payload && typeof payload === 'object' && typeof payload.event_id === 'string'
        ? payload.event_id
        : null;
    logIngest(db, 'invalid', clientEventId, validated.error, nowIso);
    return validationError(validated.error);
  }

  const {
    event_id,
    timestampMs,
    timestamp,
    zone_id,
    machine_id,
    signalDef,
    value,
    data_quality,
    source,
    scenario_tag,
  } = validated.data;

  const txResult = db.transaction(() => {
    // Enforce duplicate detection in CODE using epoch-ms normalized timestamps (R2).
    const candidates = db
      .prepare('SELECT event_id, timestamp, value FROM events WHERE machine_id = ? AND signal_type = ?')
      .all(machine_id, signalDef.signal_type);

    const duplicate = candidates.find((row) => {
      if (Date.parse(row.timestamp) !== timestampMs) {
        return false;
      }
      if (value === null && row.value === null) {
        return true;
      }
      return row.value === value;
    });

    if (duplicate) {
      const detail = `Duplicate reading for ${machine_id}/${signalDef.signal_type} at ${timestamp}`;
      logIngest(db, 'duplicate', duplicate.event_id, detail, nowIso);
      return {
        ok: false,
        status: 409,
        error: {
          code: 'DUPLICATE_EVENT',
          message: detail,
        },
      };
    }

    const existingId = db
      .prepare('SELECT event_id FROM events WHERE event_id = ?')
      .get(event_id);
    if (existingId) {
      const detail = `Duplicate event_id: ${event_id}`;
      logIngest(db, 'duplicate', event_id, detail, nowIso);
      return {
        ok: false,
        status: 409,
        error: {
          code: 'DUPLICATE_EVENT',
          message: detail,
        },
      };
    }

    const currentWatermark = getWatermark(db);
    const isLate =
      currentWatermark !== null && timestampMs < Date.parse(currentWatermark) - LATE_AFTER_S * 1000;

    // Classify BEFORE appending normal readings to the baseline (§5.2).
    let classification;
    if (signalDef.kind === 'numeric' && value !== null) {
      const baseline = getBaseline(db, machine_id, signalDef);
      classification = classify({ signal: signalDef, value, stats: baseline });
    } else {
      classification = classify({ signal: signalDef, value, stats: null });
    }

    const isLateInt = isLate ? 1 : 0;

    db.prepare(
      `INSERT INTO events (
        event_id, timestamp, zone_id, machine_id, category, signal_type,
        value, unit, baseline_min, baseline_max, data_quality, source,
        scenario_tag, reading_state, z_score, is_late, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      event_id,
      timestamp,
      zone_id,
      machine_id,
      signalDef.category,
      signalDef.signal_type,
      value,
      signalDef.unit,
      signalDef.min,
      signalDef.max,
      data_quality,
      source,
      scenario_tag,
      classification.state,
      classification.z,
      isLateInt,
      nowIso
    );

    appendIfNormal(db, machine_id, signalDef, value, classification.state);

    logIngest(
      db,
      isLate ? 'late' : 'accepted',
      event_id,
      isLate ? 'Late event accepted' : 'Event accepted',
      nowIso
    );

    const eventRecord = {
      event_id,
      timestamp,
      zone_id,
      machine_id,
      category: signalDef.category,
      signal_type: signalDef.signal_type,
      value,
      unit: signalDef.unit,
      baseline_min: signalDef.min,
      baseline_max: signalDef.max,
      data_quality,
      source,
      scenario_tag,
      reading_state: classification.state,
      z_score: classification.z,
      is_late: isLate,
      created_at: nowIso,
    };

    const zoneState = onAccepted ? onAccepted(eventRecord, { db }) : null;

    return {
      ok: true,
      eventRecord,
      reading_state: classification.state,
      zoneState,
    };
  })();

  if (!txResult.ok) {
    return txResult;
  }

  return {
    ok: true,
    status: 201,
    body: {
      event: txResult.eventRecord,
      reading_state: txResult.reading_state,
      zone_state: txResult.zoneState ?? null,
    },
  };
}
