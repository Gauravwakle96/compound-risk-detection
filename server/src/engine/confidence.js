import { CATEGORIES, STALE_AFTER_S } from '../../../shared/catalog.js';
import { compareEventRecency, toEpochMs } from './conditions.js';

function emptyFeedEntry() {
  return {
    status: 'missing',
    reasons: ['missing'],
    age_s: null,
    last_event_at: null,
  };
}

function emptyFactor(category) {
  return {
    category,
    status: 'missing',
    penalty: -25,
    reasons: ['missing'],
    detail: 'No events received',
  };
}

/**
 * Analyze feed health & score zone confidence per SPEC §5.6, R4, R5.
 * Precedence: missing (-25) > stale (-15) + degraded (-10) > ok (0).
 * Floor: 20 when the zone has received at least one event; null if empty.
 */
export function evaluateConfidenceAndFeeds(
  events,
  { asOf, windowMs, categories = CATEGORIES } = {}
) {
  const asOfMs = asOf === null || asOf === undefined ? null : toEpochMs(asOf);
  const eventsAtOrBefore =
    asOfMs !== null && Number.isFinite(asOfMs) && Array.isArray(events)
      ? events.filter((e) => {
          const tsMs = toEpochMs(e.timestamp);
          return Number.isFinite(tsMs) && tsMs <= asOfMs;
        })
      : [];

  if (asOfMs === null || eventsAtOrBefore.length === 0) {
    const feeds = {};
    const confidence_factors = categories.map((cat) => {
      feeds[cat] = emptyFeedEntry();
      return emptyFactor(cat);
    });
    return {
      confidence_score: null,
      confidence_factors,
      feeds,
    };
  }

  const latestByCategory = new Map();
  for (let idx = 0; idx < eventsAtOrBefore.length; idx += 1) {
    const evt = eventsAtOrBefore[idx];
    const candidate = evt.rowid !== undefined ? evt : { ...evt, _idx: idx };
    const prev = latestByCategory.get(evt.category);
    if (!prev || compareEventRecency(candidate, prev) > 0) {
      latestByCategory.set(evt.category, candidate);
    }
  }

  const windowMinutes = Math.round(windowMs / 60000);
  const windowStartMs = asOfMs - windowMs;
  const feeds = {};
  const confidence_factors = [];

  for (const category of categories) {
    const latest = latestByCategory.get(category);
    if (!latest) {
      feeds[category] = emptyFeedEntry();
      confidence_factors.push(emptyFactor(category));
      continue;
    }

    const tsMs = toEpochMs(latest.timestamp);
    const ageMs = asOfMs - tsMs;
    const age_s = Math.floor(ageMs / 1000);
    const last_event_at = latest.timestamp;
    const inWindow = tsMs >= windowStartMs;

    let status;
    let penalty;
    let reasons;
    let detail;

    if (!inWindow) {
      status = 'missing';
      penalty = -25;
      reasons = ['missing'];
      detail = `Latest event ${age_s}s ago (outside ${windowMinutes}m window)`;
    } else if (latest.data_quality === 'missing') {
      status = 'missing';
      penalty = -25;
      reasons = ['missing'];
      detail = `Latest event ${age_s}s ago has data_quality missing`;
    } else {
      const isStale = ageMs > STALE_AFTER_S * 1000;
      const isDegraded = latest.data_quality === 'degraded';

      if (isStale && isDegraded) {
        status = 'stale';
        penalty = -25;
        reasons = ['stale', 'degraded'];
        detail = `Latest event ${age_s}s ago (exceeds ${STALE_AFTER_S}s threshold; data_quality degraded)`;
      } else if (isStale) {
        status = 'stale';
        penalty = -15;
        reasons = ['stale'];
        detail = `Latest event ${age_s}s ago (exceeds ${STALE_AFTER_S}s threshold)`;
      } else if (isDegraded) {
        status = 'degraded';
        penalty = -10;
        reasons = ['degraded'];
        detail = `Latest event ${age_s}s ago (data_quality degraded)`;
      } else {
        status = 'ok';
        penalty = 0;
        reasons = [];
        detail = `Latest event ${age_s}s ago (within ${STALE_AFTER_S}s threshold)`;
      }
    }

    feeds[category] = {
      status,
      reasons,
      age_s,
      last_event_at,
    };

    confidence_factors.push({
      category,
      status,
      penalty,
      reasons,
      detail,
    });
  }

  const totalPenalty = confidence_factors.reduce((sum, f) => sum + f.penalty, 0);
  const confidence_score = Math.max(20, 100 + totalPenalty);

  return {
    confidence_score,
    confidence_factors,
    feeds,
  };
}

export function scoreConfidence(events, opts) {
  const { confidence_score, confidence_factors } = evaluateConfidenceAndFeeds(events, opts);
  return { confidence_score, confidence_factors };
}
