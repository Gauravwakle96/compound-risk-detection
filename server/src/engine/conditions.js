export function toEpochMs(ts) {
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts);
  return NaN;
}

/**
 * Deterministic ordering comparator per SPEC §4:
 * timestamp, then created_at, then rowid (or insertion index).
 */
export function compareEventRecency(a, b) {
  const tsDiff = toEpochMs(a.timestamp) - toEpochMs(b.timestamp);
  if (tsDiff !== 0) return tsDiff;

  const createdA = a.created_at ? toEpochMs(a.created_at) : 0;
  const createdB = b.created_at ? toEpochMs(b.created_at) : 0;
  if (createdA !== createdB) return createdA - createdB;

  const rowA = a.rowid ?? a._idx ?? 0;
  const rowB = b.rowid ?? b._idx ?? 0;
  return rowA - rowB;
}

function latestNonNullInWindow(events, { asOf, windowMs, zoneId } = {}) {
  if (asOf === null || asOf === undefined || !Array.isArray(events) || events.length === 0) {
    return [];
  }

  const asOfMs = toEpochMs(asOf);
  if (!Number.isFinite(asOfMs)) return [];
  const windowStartMs = asOfMs - windowMs;

  const latestByKey = new Map();
  for (let idx = 0; idx < events.length; idx += 1) {
    const evt = events[idx];
    if (zoneId && evt.zone_id !== zoneId) continue;
    // Null-value / missing events do not resolve or activate conditions (§5.3).
    if (evt.value === null || evt.value === undefined || evt.reading_state === 'missing') continue;

    const tsMs = toEpochMs(evt.timestamp);
    if (!Number.isFinite(tsMs) || tsMs < windowStartMs || tsMs > asOfMs) continue;

    const candidate = evt.rowid !== undefined ? evt : { ...evt, _idx: idx };
    const key = `${evt.machine_id}::${evt.signal_type}`;
    const prev = latestByKey.get(key);
    if (!prev || compareEventRecency(candidate, prev) > 0) {
      latestByKey.set(key, candidate);
    }
  }

  return Array.from(latestByKey.values());
}

/**
 * Active abnormal conditions at asOf within [asOf - windowMs, asOf] per SPEC §5.3.
 */
export function activeConditions(events, { asOf, windowMs, zoneId } = {}) {
  return latestNonNullInWindow(events, { asOf, windowMs, zoneId }).filter(
    (evt) => evt.reading_state === 'anomaly'
  );
}

/**
 * Latest watch readings at asOf within [asOf - windowMs, asOf].
 */
export function watchReadings(events, { asOf, windowMs, zoneId } = {}) {
  return latestNonNullInWindow(events, { asOf, windowMs, zoneId }).filter(
    (evt) => evt.reading_state === 'watch'
  );
}
