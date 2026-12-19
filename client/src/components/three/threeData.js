export const CATEGORY_META = {
  equipment: { label: 'Equipment', color: '#f07843', glow: '#ffb48f' },
  activity: { label: 'Activity', color: '#6f8fbb', glow: '#a9c4ea' },
  environmental: { label: 'Environment', color: '#559477', glow: '#94d2b4' },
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
