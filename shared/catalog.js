export const ZONES = {
  ZONE_A: {
    zone_id: 'ZONE_A',
    name: 'Heavy machinery',
    machines: ['MCH_A01', 'MCH_A02'],
  },
  ZONE_B: {
    zone_id: 'ZONE_B',
    name: 'Chemical processing',
    machines: ['MCH_B01', 'MCH_B02'],
  },
  ZONE_C: {
    zone_id: 'ZONE_C',
    name: 'Packaging & assembly',
    machines: ['MCH_C01', 'MCH_C02'],
  },
};

export const MACHINES = Object.fromEntries(
  Object.values(ZONES).flatMap((zone) =>
    zone.machines.map((machine_id) => [machine_id, { machine_id, zone_id: zone.zone_id }])
  )
);

export const SIGNALS = {
  vibration: {
    category: 'equipment',
    signal_type: 'vibration',
    unit: 'mm/s',
    min: 2,
    max: 5,
    typical: 3.5,
    spread: 0.5,
    kind: 'numeric',
    expected: null,
  },
  machine_temperature: {
    category: 'equipment',
    signal_type: 'machine_temperature',
    unit: '°C',
    min: 35,
    max: 65,
    typical: 50,
    spread: 4,
    kind: 'numeric',
    expected: null,
  },
  pressure: {
    category: 'equipment',
    signal_type: 'pressure',
    unit: 'bar',
    min: 4,
    max: 8,
    typical: 6,
    spread: 0.6,
    kind: 'numeric',
    expected: null,
  },
  motor_current: {
    category: 'equipment',
    signal_type: 'motor_current',
    unit: 'A',
    min: 10,
    max: 30,
    typical: 20,
    spread: 3,
    kind: 'numeric',
    expected: null,
  },
  worker_count: {
    category: 'activity',
    signal_type: 'worker_count',
    unit: 'persons',
    min: 0,
    max: 25,
    typical: 12,
    spread: 4,
    kind: 'numeric',
    expected: null,
  },
  machine_utilization: {
    category: 'activity',
    signal_type: 'machine_utilization',
    unit: '%',
    min: 0,
    max: 95,
    typical: 70,
    spread: 10,
    kind: 'numeric',
    expected: null,
  },
  maintenance_overdue: {
    category: 'activity',
    signal_type: 'maintenance_overdue',
    unit: 'flag',
    min: 0,
    max: 0,
    typical: null,
    spread: null,
    kind: 'flag',
    expected: 0,
  },
  restricted_area_entry: {
    category: 'activity',
    signal_type: 'restricted_area_entry',
    unit: 'flag',
    min: 0,
    max: 0,
    typical: null,
    spread: null,
    kind: 'flag',
    expected: 0,
  },
  operating_during_maintenance: {
    category: 'activity',
    signal_type: 'operating_during_maintenance',
    unit: 'flag',
    min: 0,
    max: 0,
    typical: null,
    spread: null,
    kind: 'flag',
    expected: 0,
  },
  ambient_temperature: {
    category: 'environmental',
    signal_type: 'ambient_temperature',
    unit: '°C',
    min: 20,
    max: 40,
    typical: 30,
    spread: 4,
    kind: 'numeric',
    expected: null,
  },
  gas_concentration: {
    category: 'environmental',
    signal_type: 'gas_concentration',
    unit: 'ppm',
    min: 0,
    max: 50,
    typical: 15,
    spread: 5,
    kind: 'numeric',
    expected: null,
  },
  ventilation_ok: {
    category: 'environmental',
    signal_type: 'ventilation_ok',
    unit: 'flag',
    min: 1,
    max: 1,
    typical: null,
    spread: null,
    kind: 'flag',
    expected: 1,
  },
};

export const CATEGORIES = ['equipment', 'activity', 'environmental'];

export const CATEGORY_WEIGHTS = {
  equipment: 30,
  activity: 25,
  environmental: 30,
};

export const WINDOW_OPTIONS = [5, 10, 15, 30, 60];
export const DEFAULT_WINDOW_MINUTES = 30;
export const STALE_AFTER_S = 600;
export const LATE_AFTER_S = 60;
export const Z_THRESHOLD = 3.5;
export const BONUS = 15;
export const BASELINE_SEED_COUNT = 30;
export const BASELINE_MAX_SAMPLES = 50;
export const BASELINE_SEED_PATTERN = [-1, -0.5, 0, 0.5, 1, 0.5, 0, -0.5];
