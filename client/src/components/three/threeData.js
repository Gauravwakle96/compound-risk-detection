export const CATEGORY_META = {
  equipment: { label: 'Equipment', color: '#d9632f', glow: '#f0a27a' },
  activity: { label: 'Activity', color: '#4f74a3', glow: '#9db9dd' },
  environmental: { label: 'Environment', color: '#3f7f66', glow: '#8cc4ab' },
};

export const CATEGORY_ORDER = ['equipment', 'activity', 'environmental'];

export function getActiveCategories(state) {
  const alerts = state?.alerts || [];
  const active = new Set();
  for (const alert of alerts) {
    if (alert.status === 'closed') continue;
    if (alert.compound_active) {
      for (const category of alert.categories || []) active.add(category);
    }
  }
  return active;
}

export function getCategoryCounts(state) {
  const events = state?.recent_events || [];
  return Object.fromEntries(
    CATEGORY_ORDER.map((category) => [
      category,
      events.filter((event) => event.category === category).length,
    ])
  );
}

export function getZoneRisk(state) {
  const zones = state?.zones || [];
  return zones.map((zone) => ({
    zone_id: zone.zone_id,
    name: zone.name,
    score: Number(zone.risk_score) || 0,
    level: zone.risk_level || 'low',
    compound: Boolean(zone.compound_active),
    conditions: (zone.conditions || []).length,
  }));
}
