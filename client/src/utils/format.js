export function formatUtcClock(iso) {
  if (!iso) return 'No data yet';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return String(iso);
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss} UTC`;
}

export function formatUtcTimeShort(iso) {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return String(iso);
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${min}:${ss}Z`;
}

export function formatDurationSeconds(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '—';
  }
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM === 0 ? `${h}h` : `${h}h ${remM}m`;
}

/**
 * Computes age strictly relative to the API-provided `asOf` watermark,
 * never the browser wall clock.
 */
export function formatAgeFromAsOf(timestampIso, asOfIso) {
  if (!timestampIso || !asOfIso) return '—';
  const tsMs = Date.parse(timestampIso);
  const asOfMs = Date.parse(asOfIso);
  if (!Number.isFinite(tsMs) || !Number.isFinite(asOfMs)) return '—';
  const diffSec = Math.round((asOfMs - tsMs) / 1000);
  if (diffSec < 0) return `t+${Math.abs(diffSec)}s`;
  return `${formatDurationSeconds(diffSec)} ago`;
}

export function formatSignalLabel(signalType) {
  if (!signalType) return '';
  return signalType
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatCategoryLabel(category) {
  if (!category) return '';
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function formatReadingValue(value, unit) {
  if (value === null || value === undefined) return 'Missing';
  if (unit === 'flag') return value === 1 ? 'Flagged (1)' : 'Clear (0)';
  return unit ? `${value} ${unit}` : String(value);
}

export function formatApiError(err, fallback = 'Request failed. Please try again.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  const code = err.code || err?.error?.code;
  const message = err.message || err?.error?.message;
  if (code === 'DUPLICATE_EVENT') {
    return message || 'Duplicate event ignored — an identical reading already exists.';
  }
  if (code === 'VALIDATION_ERROR') {
    return message || 'Please check the submitted fields and try again.';
  }
  if (code === 'NOT_FOUND') {
    return message || 'The requested record could not be found.';
  }
  if (code === 'INVALID_TRANSITION') {
    return message || 'This status transition is no longer allowed.';
  }
  if (code === 'SIMULATOR_NOT_STARTED') {
    return message || 'Start a scenario before stepping through events.';
  }
  return message || fallback;
}
