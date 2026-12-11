CREATE TABLE IF NOT EXISTS events (
  event_id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  zone_id TEXT NOT NULL,
  machine_id TEXT NOT NULL,
  category TEXT NOT NULL,
  signal_type TEXT NOT NULL,
  value REAL,
  unit TEXT NOT NULL,
  baseline_min REAL NOT NULL,
  baseline_max REAL NOT NULL,
  data_quality TEXT NOT NULL CHECK (data_quality IN ('good', 'degraded', 'missing')),
  source TEXT NOT NULL CHECK (source IN ('simulator', 'manual')),
  scenario_tag TEXT,
  reading_state TEXT NOT NULL CHECK (reading_state IN ('normal', 'watch', 'anomaly', 'missing')),
  z_score REAL,
  is_late INTEGER NOT NULL DEFAULT 0 CHECK (is_late IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_zone_timestamp
  ON events (zone_id, timestamp);

CREATE INDEX IF NOT EXISTS idx_events_machine_signal_timestamp
  ON events (machine_id, signal_type, timestamp);

-- Backstop only: SQLite treats NULLs as distinct, so duplicate detection is enforced in code (R2).
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_unique_reading
  ON events (machine_id, signal_type, timestamp, value);

CREATE TABLE IF NOT EXISTS baselines (
  machine_id TEXT NOT NULL,
  signal_type TEXT NOT NULL,
  samples TEXT NOT NULL,
  PRIMARY KEY (machine_id, signal_type)
);

CREATE TABLE IF NOT EXISTS alerts (
  alert_id TEXT PRIMARY KEY,
  zone_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'investigating', 'closed')),
  risk_score INTEGER NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  confidence_score INTEGER NOT NULL,
  compound_active INTEGER NOT NULL CHECK (compound_active IN (0, 1)),
  categories TEXT NOT NULL,
  created_asof TEXT NOT NULL,
  updated_asof TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_evidence (
  alert_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  category TEXT NOT NULL,
  contribution INTEGER NOT NULL,
  peak_contribution INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('active', 'resolved', 'expired', 'superseded')),
  is_late INTEGER NOT NULL DEFAULT 0 CHECK (is_late IN (0, 1)),
  added_asof TEXT NOT NULL,
  resolved_asof TEXT,
  PRIMARY KEY (alert_id, event_id),
  FOREIGN KEY (alert_id) REFERENCES alerts (alert_id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events (event_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alert_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id TEXT NOT NULL,
  action TEXT NOT NULL,
  previous TEXT,
  new TEXT,
  note TEXT,
  at_asof TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (alert_id) REFERENCES alerts (alert_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ingest_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'duplicate', 'late', 'invalid')),
  event_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
