import { BONUS, CATEGORIES, CATEGORY_WEIGHTS, SIGNALS, Z_THRESHOLD } from '../../../shared/catalog.js';
import { compareEventRecency } from './conditions.js';

export function round2(num) {
  const rounded = Math.round(num * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Severity factor f per SPEC §5.4.
 * Flags -> 1.0. Numeric -> min(1, 0.6 + 0.4 * (|z| - 3.5) / 2.5), clamped to [0, 1].
 */
export function severityFactor(state) {
  if (state === null || state === undefined) return 0;

  if (typeof state === 'number') {
    if (!Number.isFinite(state)) return 0;
    return Math.max(0, Math.min(1, 0.6 + (0.4 * (Math.abs(state) - Z_THRESHOLD)) / 2.5));
  }

  const def = state.signal_type ? SIGNALS[state.signal_type] : null;
  if (def?.kind === 'flag' || state.kind === 'flag') {
    return 1.0;
  }

  const z = state.z_score ?? state.z ?? null;
  if (z === null || z === undefined) {
    return 1.0;
  }
  if (!Number.isFinite(z)) return 0;

  return Math.max(0, Math.min(1, 0.6 + (0.4 * (Math.abs(z) - Z_THRESHOLD)) / 2.5));
}

/**
 * Keep the strongest active condition per category (highest f, then newest) per SPEC §5.5.
 */
export function correlate(conditions) {
  if (!Array.isArray(conditions) || conditions.length === 0) {
    return [];
  }

  const bestByCategory = new Map();
  for (let idx = 0; idx < conditions.length; idx += 1) {
    const cond = conditions[idx];
    if (!cond || !cond.category) continue;

    const f = typeof cond.f === 'number' ? cond.f : severityFactor(cond);
    const candidate = cond.rowid !== undefined ? { ...cond, f } : { ...cond, f, _idx: idx };
    const current = bestByCategory.get(cond.category);

    if (!current) {
      bestByCategory.set(cond.category, candidate);
      continue;
    }

    if (candidate.f > current.f) {
      bestByCategory.set(cond.category, candidate);
    } else if (candidate.f === current.f && compareEventRecency(candidate, current) > 0) {
      bestByCategory.set(cond.category, candidate);
    }
  }

  const ordered = [];
  for (const category of CATEGORIES) {
    if (bestByCategory.has(category)) {
      ordered.push(bestByCategory.get(category));
    }
  }
  for (const [category, winner] of bestByCategory.entries()) {
    if (!CATEGORIES.includes(category)) {
      ordered.push(winner);
    }
  }
  return ordered;
}

export function riskLevel(score) {
  if (score < 40) return 'low';
  if (score < 60) return 'medium';
  if (score < 80) return 'high';
  return 'critical';
}

/**
 * Score zone risk per SPEC §5.5.
 */
export function scoreRisk(conditionsOrCorrelated) {
  const list = Array.isArray(conditionsOrCorrelated)
    ? conditionsOrCorrelated
    : conditionsOrCorrelated && typeof conditionsOrCorrelated === 'object'
      ? Object.values(conditionsOrCorrelated).filter(Boolean)
      : [];

  const winners = correlate(list);
  if (winners.length === 0) {
    return {
      risk_score: 0,
      risk_level: 'low',
      compound: false,
      contributions: [],
    };
  }

  const contributions = winners.map((winner) => {
    const f = typeof winner.f === 'number' ? winner.f : severityFactor(winner);
    const weight = CATEGORY_WEIGHTS[winner.category] ?? 0;
    const contribution = Math.round(weight * f);
    return {
      category: winner.category,
      event_id: winner.event_id,
      machine_id: winner.machine_id,
      signal_type: winner.signal_type,
      severity: round2(f),
      weight,
      contribution,
    };
  });

  const compound = winners.length >= 2;
  const bonus = compound ? BONUS : 0;
  const totalContrib = contributions.reduce((sum, item) => sum + item.contribution, 0);
  const risk_score = Math.min(100, totalContrib + bonus);

  return {
    risk_score,
    risk_level: riskLevel(risk_score),
    compound,
    contributions,
  };
}
