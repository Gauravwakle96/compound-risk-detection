# Demo Script — Compound Risk Monitor

**Target runtime:** `2:50` (under 3:00 limit)  
**Deployed app:** https://compound-risk-monitor.onrender.com

---

## Timed Demo Beats

### 0:00–0:15 · The Problem
- **Click:** Start on `Overview` (pointing to the `SIMULATED DATA · SYNTHETIC EVENTS` banner, the three independent zone cards `ZONE_A`, `ZONE_B`, `ZONE_C`, and the `30 min` `Window` selector), then click `Simulator` in the top navigation bar.
- **Say:** "Single-sensor alarms flood operators with isolated alerts while missing moderate failures that combine across equipment, activity, and environment in the same zone. Compound Risk Monitor scores multi-category co-occurrence per zone separately from telemetry confidence—using synthetic data and never issuing machine commands."

### 0:15–0:40 · Scenario 1 — Isolated Signals Are Not an Alert
- **Click:** On `Simulator` with `1 · Separate zones` pre-started (`Step 0 / 3`; click `Restart` if needed), click `Step` three times (`#0` `ZONE_A` vibration `9.2 mm/s`, `#1` `ZONE_B` `maintenance_overdue`, `#2` `ZONE_C` `ambient_temperature` `72 °C`), then click `Overview` to display all three zone cards and `Open Incidents: 0`.
- **Say:** "All three readings are genuine anomalies, yet because they land in separate zones—`ZONE_A` at risk `30`, `ZONE_B` at `25`, and `ZONE_C` at `30`, each `LOW` with `50%` confidence and `compound: no`—zero alerts fire. Zones never combine across facility boundaries."

### 0:40–1:15 · Scenario 2 — Combined Zone Alert & Incident Inspection
- **Click:** Click `Simulator`, select `2 · Combined zone`, and click `Start Scenario`. Click `Step` for `#0` (`vibration` `9.2 mm/s` → risk `30` low, no alert), `#1` (`maintenance_overdue = 1` → `Incident created` at risk `70` `HIGH`, confidence `75%`), and `#2` (`ambient_temperature` `88 °C` → `Incident updated` `70 → 100` `CRITICAL`, confidence `100%`). On Step `#2`, click `Inspect incident` and scroll past **Assessment Explanation**, **Evidence Timeline**, **Confidence Factors**, and **Playbook Guidance**.
- **Say:** "Putting those exact signals into `ZONE_A` creates an alert at `70` (`high`) with `75%` confidence when two categories overlap (`30 + 25 + 15` bonus, while `environmental` is missing), then updates the same `alert_id` to `100` (`critical`) and `100%` confidence when ambient heat arrives. Inside the incident, supervisors get a non-causal co-occurrence explanation, a window-shaded evidence timeline, feed-health penalties, and an illustrative inspection playbook."

### 1:15–1:45 · Scenario 3 — Condition Clears & 5-Minute Window Expiration
- **Click:** Click `Simulator`, select `3 · Condition resolved`, click `Start Scenario`, and click `Step` four times (`#0` vibration `9.2`, `#1` maintenance overdue, `#2` ambient `88 °C` → `100`, `#3` ambient `38 °C` at `+8 min` → `Incident updated` `100 → 70`). Click `Inspect incident` on Step `#3` to highlight environmental evidence as `Resolved` (`0 / peak 30`), then change the header `Window` dropdown from `30 min` to `5 min` (restore to `30 min` or proceed directly—`Start Scenario` resets it to `30 min`).
- **Say:** "When ambient temperature returns to `38 °C` at `+8 min`, the same alert drops to `70` (`high`) with environmental evidence marked `Resolved` (`0 / peak 30`). Switching the window to `5 min` moves the two older readings outside the shaded window so they mark `Expired`, yet the alert stays open—awaiting supervisor closure."

### 1:45–2:05 · Scenario 4 — Busy But Safe (Two Watch Readings)
- **Click:** Click `Simulator`, select `4 · Benign high activity`, click `Start Scenario`, and click `Step` four times (`#0` `motor_current` `28 A`, `#1` `worker_count` `24 persons`, `#2` `machine_utilization` `92 %`, `#3` `ambient_temperature` `38 °C`). Click `Overview` and point to `ZONE_A`'s `Watch Readings (2)` section.
- **Say:** "During busy but in-bounds work, `Motor Current` (`28 A`) and `Worker Count` (`24 persons`) exceed the robust z-score threshold inside normal catalog limits, surfacing as two unscored `Watch` readings for operator visibility. Zero anomalies and zero alerts fire, keeping `ZONE_A` at risk `0` (`LOW`) with `100%` confidence."

### 2:05–2:35 · Scenarios 5–6 — Confidence Penalties, Late Arrival & Duplicate Rejection
- **Click:** Click `Simulator`, select `5 · Stale and degraded data`, click `Start Scenario`, and click `Step` three times—pointing at Step `#2` (`ZONE_B` risk `70` `HIGH`, confidence `75%`). Immediately select `6 · Late and duplicate events`, click `Start Scenario`, click `Step` four times (`#0` vibration `9.2`, `#1` ambient `88 °C` at `+5 min` → `ZONE_A` risk `75` `HIGH`, confidence `75%`; `#2` late `maintenance_overdue` at `+2 min` → `Accepted (Late)`, same alert escalates `75 → 100` `CRITICAL`, confidence `100%`; `#3` duplicate of `#2` → `Duplicate ignored (HTTP 409)` with top bar `accepted 3`, `late 1`, `duplicate 1`), then click `Inspect incident` on Step `#2` (right below Step `#3`).
- **Say:** "In Scenario 5, a stale environmental feed (`> 600 s`, `−15`) and degraded equipment reading (`−10`) reduce `ZONE_B` confidence to `75%` without changing its `70` (`high`) risk alert. In Scenario 6, an event arriving past the `60 s` late cutoff retroactively escalates `ZONE_A` from `75` to `100` (`critical`) with a `Late` tag, while replaying that same payload returns `409` and leaves state and history unchanged."

### 2:35–2:45 · Acknowledge and Close an Incident
- **Click:** On Scenario 6's `IncidentDetail` page (`/incidents/<alert_id>`), click `Acknowledge`, then click `Close Incident` and click `Confirm Close`, pointing briefly to the `Incident History` log.
- **Say:** "Supervisors acknowledge open alerts and confirm terminal closure explicitly—never via auto-close—writing `created`, `score_updated`, and `status_changed` records into the incident audit history."

### 2:45–2:50 · Limits and Next Steps
- **Click:** Stay on the closed incident view (or click `Overview` to frame the header and `SIMULATED DATA · SYNTHETIC EVENTS` badge).
- **Say:** "All telemetry and playbooks here are synthetic on a shared SQLite demo store; next steps beyond the hackathon are live OPC-UA/MQTT sensor ingestion, thresholds calibrated with safety engineers, and authenticated multi-tenant isolation."

---

## Pre-flight Checklist

Complete these steps **3 minutes before recording**:

- [ ] Open the live URL (`https://compound-risk-monitor.onrender.com`) **3 minutes early** so the Render free-tier instance finishes any cold-start wake-up (30–60 s).
- [ ] Go to `Simulator`, select `1 · Separate zones`, and click `Start Scenario` / `Restart` on Scenario 1 so the shared database is cleanly reset (`Step 0 / 3`).
- [ ] Verify the header `Window` dropdown is set to `30 min`.
- [ ] Click `Overview` so the recording starts on the clean 3-zone overview (or stay on `Simulator` if starting straight into playback).
- [ ] Set browser zoom to `100%`.
- [ ] Close all other browser tabs and unnecessary background windows.
- [ ] Mute desktop and browser notifications (enable Do Not Disturb).
