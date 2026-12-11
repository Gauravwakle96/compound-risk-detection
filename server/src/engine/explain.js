import { CATEGORIES, DEFAULT_WINDOW_MINUTES, SIGNALS } from '../../../shared/catalog.js';

const SIGNAL_LABELS = {
  vibration: 'abnormal vibration',
  machine_temperature: 'abnormal machine temperature',
  pressure: 'abnormal pressure',
  motor_current: 'abnormal motor current',
  worker_count: 'abnormal worker count',
  machine_utilization: 'abnormal machine utilization',
  maintenance_overdue: 'overdue maintenance',
  restricted_area_entry: 'restricted area entry',
  operating_during_maintenance: 'operating during maintenance',
  ambient_temperature: 'elevated ambient temperature',
  gas_concentration: 'elevated gas concentration',
  ventilation_ok: 'ventilation fault',
};

function describeCondition(cond) {
  const def = SIGNALS[cond.signal_type];
  if (
    def &&
    def.kind === 'numeric' &&
    typeof cond.value === 'number' &&
    typeof def.typical === 'number' &&
    cond.value < def.typical
  ) {
    if (cond.signal_type === 'ambient_temperature') return 'low ambient temperature';
    if (cond.signal_type === 'gas_concentration') return 'abnormal gas concentration';
  }
  return SIGNAL_LABELS[cond.signal_type] || `abnormal ${cond.signal_type.replaceAll('_', ' ')}`;
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

function joinWithAnd(items) {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Server-generated non-causal explanation per SPEC §1, §5.9, §7a.
 */
export function explain({
  zone_id,
  conditions = [],
  confidence_factors = [],
  windowMinutes = DEFAULT_WINDOW_MINUTES,
}) {
  const ordered = [...conditions].sort(
    (a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category)
  );

  const parts = ordered.map((cond) => ({
    category: cond.category,
    signal_type: cond.signal_type,
    machine_id: cond.machine_id,
    phrase: `${describeCondition(cond)} (${cond.category})`,
  }));

  let text;
  if (parts.length === 0) {
    text = `No active abnormal conditions remain in ${zone_id} within ${windowMinutes} min. Co-occurrence warrants inspection; it does not establish a cause.`;
  } else if (parts.length === 1) {
    text = `${capitalize(parts[0].phrase)} observed in ${zone_id} within ${windowMinutes} min (single active category). Co-occurrence warrants inspection; it does not establish a cause.`;
  } else {
    const joined = joinWithAnd(parts.map((p) => p.phrase));
    text = `${capitalize(joined)} co-occurred in ${zone_id} within ${windowMinutes} min. Co-occurrence warrants inspection; it does not establish a cause.`;
  }

  const limits = confidence_factors
    .filter((f) => f.status !== 'ok')
    .map((f) => {
      const label =
        f.status === 'stale' && f.reasons.includes('degraded')
          ? 'stale and degraded'
          : f.status;
      return `${f.category} feed ${label}: ${f.detail}`;
    });

  return {
    text,
    parts,
    limits,
  };
}
