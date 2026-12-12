export const SCENARIO_PRESENTER_META = {
  separate_zones: {
    expectedOutcome: '0 alerts · 3 isolated low-risk zone conditions (30 / 25 / 30)',
    stepHints: [
      'High vibration in Zone A adds an isolated equipment anomaly (risk 30 low, no alert).',
      'Overdue maintenance in Zone B adds a separate activity issue — zones never combine.',
      'High ambient heat in Zone C stays isolated, so all three zones remain non-compound.',
    ],
  },
  combined_zone: {
    expectedOutcome: '1 Zone A alert · 70 high (75% conf) → 100 critical (100% conf)',
    stepHints: [
      'High vibration in Zone A starts as a single-category anomaly (no alert yet).',
      'Overdue maintenance in the same zone combines two categories and creates an alert at 70 high (75% confidence because environmental data is missing).',
      'High ambient heat completes all three categories, escalating the same alert to 100 critical with 100% confidence.',
    ],
  },
  condition_resolved: {
    expectedOutcome: '100 critical → drops to 70 high (100% conf) when heat clears',
    stepHints: [
      'High vibration in Zone A starts as an isolated anomaly (risk 30 low).',
      'Overdue maintenance in Zone A creates the compound alert at 70 high.',
      'High ambient heat escalates the alert to 100 critical.',
      'Eight minutes later, ambient temperature returns to normal (38 °C). Environmental evidence turns Resolved and the alert drops to 70 high.',
    ],
  },
  benign_activity: {
    expectedOutcome: '0 alerts · 0 anomalies · 2 unscored watch readings',
    stepHints: [
      'Motor current is elevated (28 A) yet inside normal bounds, so it shows as an unscored Watch reading.',
      'Worker count is busy (24 persons) yet inside normal bounds — a second unscored Watch reading.',
      'High utilization (92%) stays within normal limits.',
      'Warm ambient temperature (38 °C) is normal; busy operations produce 0 alerts and 2 watch readings.',
    ],
  },
  stale_and_degraded: {
    expectedOutcome: '1 Zone B alert · 70 high · confidence drops to 75% (stale + degraded)',
    stepHints: [
      'A normal ambient reading arrives 12 minutes earlier and will age past the 10-minute freshness threshold.',
      'Degraded vibration anomaly in Zone B scores risk 30 low while lowering confidence for poor sensor quality.',
      'Operating during maintenance triggers a Zone B compound alert at 70 high, while stale and degraded feeds drop confidence to 75%.',
    ],
  },
  late_and_duplicate: {
    expectedOutcome: '75 high → late event jumps to 100 critical → duplicate ignored',
    stepHints: [
      'High vibration in Zone A arrives first (risk 30 low, no alert yet).',
      'Five minutes later, high ambient heat in Zone A creates an alert at 75 high (75% confidence, activity missing).',
      'This reading arrived 3 minutes late but still counts. Watch the same alert jump from 75 to 100.',
      'Re-sending that same reading is ignored as a duplicate, keeping counters at accepted 3, late 1, duplicate 1.',
    ],
  },
};

export function getScenarioMeta(name) {
  return (
    SCENARIO_PRESENTER_META[name] || {
      expectedOutcome: 'Synthetic scenario progression',
      stepHints: [],
    }
  );
}
