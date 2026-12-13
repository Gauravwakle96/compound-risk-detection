# Compound Risk Monitor — SPEC (source of truth)

HackStack Round II · AI-01 · Spec v1.1 (2026-12-10)

## 0. How to use this file
- If code and this file disagree, this file wins. Agents must not edit this file or `shared/scenarios.json`.
- Stop and ask ONLY if two parts of this SPEC directly contradict each other.
- If something is merely underspecified, choose the smallest reasonable option, keep going, and list it under "Assumptions" in your report (see R8).
- Section numbers are stable. Prompts reference them (§2, §5.x, §6, §7, §7a, §8, §9).

## 1. Product rules
- Detects combinations of abnormal signals (equipment / activity / environmental) in the same zone within a time window; scores risk and confidence separately; explains evidence; a supervisor can acknowledge / investigate / close.
- All data is synthetic. The UI always shows "SIMULATED DATA · SYNTHETIC EVENTS". The system never controls machinery and no UI control may imply it can.
- Co-occurrence is not causation. Copy says "co-occurred", "may indicate", "warrants inspection". Never "caused" or "will fail".
- Missing, stale or degraded data lowers confidence only. It never changes risk and is never shown as "safe".

## 2. Catalog (code: `shared/catalog.js`, generated from this table)
Zones: ZONE_A Heavy machinery (MCH_A01, MCH_A02); ZONE_B Chemical processing (MCH_B01, MCH_B02); ZONE_C Packaging & assembly (MCH_C01, MCH_C02).
Any machine may report any signal, including environmental ones (see R3).

| category | signal_type | unit | min | max | typical | spread | kind |
|---|---|---|---|---|---|---|---|
| equipment | vibration | mm/s | 2 | 5 | 3.5 | 0.5 | numeric |
| equipment | machine_temperature | °C | 35 | 65 | 50 | 4 | numeric |
| equipment | pressure | bar | 4 | 8 | 6 | 0.6 | numeric |
| equipment | motor_current | A | 10 | 30 | 20 | 3 | numeric |
| activity | worker_count | persons | 0 | 25 | 12 | 4 | numeric |
| activity | machine_utilization | % | 0 | 95 | 70 | 10 | numeric |
| activity | maintenance_overdue | flag | 0 | 0 | – | – | flag, expected 0 |
| activity | restricted_area_entry | flag | 0 | 0 | – | – | flag, expected 0 |
| activity | operating_during_maintenance | flag | 0 | 0 | – | – | flag, expected 0 |
| environmental | ambient_temperature | °C | 20 | 40 | 30 | 4 | numeric |
| environmental | gas_concentration | ppm | 0 | 50 | 15 | 5 | numeric |
| environmental | ventilation_ok | flag | 1 | 1 | – | – | flag, expected 1 |

Category weights: equipment 30, activity 25, environmental 30. Correlation bonus: 15.

## 3. Event ingest
Payload: `timestamp` (ISO UTC), `zone_id`, `machine_id`, `signal_type`, `value` (number or null), `data_quality` ('good' | 'degraded' | 'missing', default good), `source` ('simulator' | 'manual'), `scenario_tag`?, `event_id`? (optional client key).
Server derives: category, unit, baseline_min/max snapshot, event_id ("evt_" + 8 hex), reading_state, z_score, is_late, created_at.
- **422** if: unknown zone or signal, machine not in the given zone, non-finite value, flag value not 0/1, unparseable timestamp. `value` may be null only when `data_quality` = 'missing'. Counted in `ingest_log` as "invalid" and stored nowhere else.
- **409 duplicate**: same machine_id + signal_type + timestamp + value already stored (comparison rules in R2). Nothing is stored; counted in `ingest_log`.
- **Late**: timestamp < watermark − 60 s. Stored with `is_late` = 1, counted, zone re-evaluated.
- `data_quality` 'missing' (value null): stored, reading_state 'missing' (R1), never anomalous, feed status 'missing' (R4).

## 4. Time model (no wall clock inside the engine)
- asOf = watermark = max timestamp over stored events. The engine receives asOf as a parameter and never calls `Date.now()` or `new Date()`.
- The API returns `as_of`. The UI computes every age from `as_of`, never from the browser clock. Manual injection defaults its timestamp to `as_of`.
- `window_minutes` default 30, allowed 5 / 10 / 15 / 30 / 60, changeable at runtime (re-evaluates all zones). STALE_AFTER = 600 s. LATE_AFTER = 60 s.
- Equal timestamps: later `created_at` wins, then higher rowid.

## 5. Detection pipeline (pure functions in `server/src/engine`, each unit-tested)

**5.1 Baselines.** Per (machine_id, signal_type) for numeric signals: up to 50 samples, seeded with 30 deterministic normal samples: sample_i = typical + spread × P[i mod 8], P = [-1, -0.5, 0, 0.5, 1, 0.5, 0, -0.5]. Seed median = typical; seed MAD = 0.5 × spread. After seeding, append only readings whose state is 'normal' (drop oldest). Anomaly, watch and missing readings never enter the baseline.

**5.2 Reading state** (computed BEFORE appending to the baseline).
- Flags: 'anomaly' if value ≠ expected, else 'normal'.
- Numeric: z = 0.6745 × (x − median) / MAD (if MAD = 0 use 0.5 × spread); outside = x < min or x > max. state = 'anomaly' if outside AND |z| ≥ 3.5; 'watch' if exactly one of (outside, |z| ≥ 3.5); else 'normal'. Watch is displayed, never scored.
- value null (data_quality 'missing'): state 'missing' (R1), z null.

**5.3 Active conditions at asOf.** For each (machine_id, signal_type) take the latest event with asOf − window ≤ timestamp ≤ asOf. If its state is 'anomaly' it is an active condition. A later normal reading resolves it. Null-value events are ignored here.

**5.4 Severity factor f.** Flags 1.0. Numeric: f = min(1, 0.6 + 0.4 × (|z| − 3.5) / 2.5), saturating at |z| ≥ 6.

**5.5 Risk.** Per zone, group active conditions by category and keep the strongest per category (highest f, then newest). contribution = round(weight × f). If ≥ 2 categories: compound = true and add the bonus. risk = min(100, Σ contributions + bonus). One category: compound = false, no bonus, risk = that contribution. No conditions: risk 0. Levels: <40 low, 40–59 medium, 60–79 high, ≥80 critical. Zones are never combined.

**5.6 Confidence** (independent of anomalies; precedence and stacking in R4). For each of the zone's 3 categories, look at the latest event of any signal in that category at or before asOf, then derive a feed status:
- missing (−25): no event in the window, or the latest event has data_quality 'missing'.
- stale (−15): age > STALE_AFTER.
- degraded (−10): data_quality 'degraded'.
- stale and degraded stack (−25 total).
confidence = max(20, 100 − Σ penalties). Return `confidence_factors`, exactly one entry per category.

**5.7 Reconciliation** `evaluateZone(zone, asOf)`: runs after every accepted event, config change and reset. Open alert = status in active | acknowledged | investigating.
- compound and no open alert → create alert (status active), evidence rows, history 'created'.
- open alert exists → update in place (same alert_id): evidence added, or marked 'resolved' (condition cleared) or 'expired' (left the window); scores updated; history 'score_updated' with previous/new JSON only when something changed.
- open alert and no longer compound → stays open, `compound_active` = false, UI says "no longer compound — awaiting supervisor closure". Never auto-close. Risk = residual contribution.
- closed is terminal; a new compound afterwards creates a NEW alert.
- Idempotent: evaluating twice on the same data changes nothing and writes no history.

**5.8 Lifecycle.** active → acknowledged | investigating | closed; acknowledged → investigating | closed; investigating → closed. Anything else → 409. Each transition writes history with an optional note.

**5.9 Explanation** (server-generated `{text, parts[], limits[]}`). Example text: "Abnormal vibration (equipment), overdue maintenance (activity) and elevated ambient temperature (environmental) co-occurred in ZONE_A within 30 min. Co-occurrence warrants inspection; it does not establish a cause." Stale, degraded or missing feeds go under `limits`.

**5.10 Recommendations** from `shared/playbook.json`, labelled "Illustrative playbook — not a certified safety procedure". Inspection and verification steps only, never machine commands. Matching, ordering and shape are in R7. The playbook MUST contain a rule with id "generic" (match_all: []).

## 6. Expected results (hand-computed; tests are the check)

| Scenario | Checkpoint | Expected |
|---|---|---|
| 1 separate_zones | after step 2 | 0 alerts; 3 isolated anomalies; every zone compound = false |
| 2 combined_zone | after step 0 | 0 alerts (equipment only, not compound) |
| | after step 1 | exactly 1 alert, ZONE_A, risk 70 high, confidence 75 (environmental missing −25), compound = true |
| | after step 2 | SAME alert_id, risk 100 critical, confidence 100, 3 evidence rows, history has score_updated |
| 3 condition_resolved | after step 2 | same as scenario 2 after step 2 |
| | after step 3 (temp 38 at +8 min) | SAME alert_id, risk 70 high, confidence 100, environmental evidence 'resolved' (contribution 0, peak_contribution 30), history has score_updated |
| 4 benign_activity | after step 3 | 0 alerts, 0 anomalies, exactly 2 watch readings (motor_current 28, worker_count 24) |
| 5 stale_and_degraded | after step 2 | 1 alert ZONE_B, risk 70 high, confidence 75 (environmental stale −15, equipment degraded −10) |
| 6 late_and_duplicate | after step 1 | alert ZONE_A, risk 75 high, confidence 75 (activity missing −25) |
| | after step 2 (late event) | SAME alert_id, risk 100 critical, confidence 100, maintenance evidence flagged late |
| | after step 3 (duplicate) | 409, no change; ingest_log duplicate = 1, late = 1 |

If a computed number differs from this table, do NOT change catalog values or this file to force a pass. Report which rule produced the difference.

## 7. API (JSON; errors are `{error:{code,message}}`)
- `GET /api/health` → `{ok:true}`
- `GET /api/state` → `{as_of, simulated:true, config:{window_minutes}, zones:[ZoneState], alerts:[AlertSummary] (open first, then risk desc), recent_events:[last 30, newest first], ingest:{accepted,duplicate,late,invalid}}`
  - ZoneState: `{zone_id, name, compound_active, risk_score, risk_level, confidence_score, conditions:[Condition], watch:[Reading], feeds:{equipment|activity|environmental: {status, reasons[], age_s, last_event_at}}}`
  - AlertSummary: `{alert_id, zone_id, status, risk_score, risk_level, confidence_score, compound_active, categories[], created_asof, updated_asof}`
- `GET /api/alerts/:id` → AlertSummary + `{explanation, evidence:[{event_id, category, signal_type, machine_id, value, unit, baseline_min, baseline_max, timestamp, reading_state, z_score, contribution, peak_contribution, state: active|resolved|expired, is_late, data_quality}], confidence_factors[], recommendations, history[]}`
- `PATCH /api/alerts/:id/status` `{status, note?}`
- `POST /api/events` (single event) → 201 `{event, reading_state, zone_state}` | 409 | 422
- `GET /api/config`; `PUT /api/config` `{window_minutes}`
- `GET /api/simulator/scenarios` → `[{name, title, description, steps}]`
- `POST /api/simulator/start` `{scenario}` → resets data, stores the scenario base time, returns step previews
- `POST /api/simulator/step` `{scenario, index}` → ingests that step at base + t; a `{dup_of: n}` step re-sends step n's exact payload
- `POST /api/reset` (only when `ENABLE_RESET=true`)

Playback pacing belongs to the client. The server holds only the scenario base time.

## 7a. Response shapes and fixture rules
- IDs: alert_id = "alt_" + 8 hex (e.g. alt_3f9a1c2e); event_id = "evt_" + 8 hex.
- Numbers: z_score and severity to 2 decimals; ages in integer seconds; timestamps ISO UTC with "Z".
- Condition (active anomaly): `{event_id, zone_id, machine_id, category, signal_type, value, unit, baseline_min, baseline_max, timestamp, z_score (null for flags), severity (the f factor), contribution}`.
- Watch reading: same fields minus `contribution`, plus `reading_state: "watch"`.
- recent_events item: `{event_id, timestamp, zone_id, machine_id, category, signal_type, value, unit, data_quality, reading_state, z_score, is_late}`.
- feeds[category]: `{status: ok|stale|degraded|missing, reasons[], age_s (null if no event), last_event_at (null if no event)}`.
- ZoneState exists for all 3 zones. A zone with no conditions: risk_score 0, risk_level "low", compound_active false. A zone with one isolated condition: risk_score = that condition's contribution, risk_level per §5.5, compound_active false. A zone that has never received an event: confidence_score null, all feeds "missing" (R5).
- explanation: `{text, parts:[{category, signal_type, machine_id, phrase}], limits:[string]}`.
- history item: `{action, at_asof, previous (JSON|null), new (JSON|null), note}`. 
- alert_history.action ∈ {created, score_updated, status_changed}. status_changed covers every lifecycle PATCH (acknowledge/investigate/close); the actual transition is read from previous.status / new.status, not from the action name.
- Flags: no baseline row, z_score null, severity 1.0, unit "flag".
- A `{dup_of: n}` step re-sends step n's identical payload, including timestamp and value.

### Fixture definitions (base time 2026-12-10T09:00:00Z)
- `state.separate_zones.json` = Scenario 1 after step 2. as_of 09:04:00Z. 0 alerts. ZONE_A, ZONE_B and ZONE_C each have one isolated condition, compound_active false, risk_score 30 / 25 / 30 (all "low"), confidence 50 (one fresh feed, two missing). ingest `{accepted:3, duplicate:0, late:0, invalid:0}`. recent_events lists 3 events, newest first.
- `state.combined_zone.json` = Scenario 2 after step 2. as_of 09:03:00Z. 1 alert (alt_3f9a1c2e, ZONE_A, risk 100 critical, confidence 100, compound_active true). ZONE_B and ZONE_C have never received an event (confidence null, feeds missing). recent_events lists 3 events, newest first.
- `alert.combined_zone.json` = that alert's detail. created_asof 09:01:30Z, updated_asof 09:03:00Z. History: "created" at 09:01:30Z (risk 70, confidence 75), then "score_updated" at 09:03:00Z (risk 70→100, confidence 75→100). 3 evidence rows, all "active". confidence_factors all "ok". `recommendations` must be produced by the R7 algorithm from the rules actually written in `shared/playbook.json`.

## 8. Tech rules
Node 24 (matches the dev machine and Render's default; pinned by `engines` `>=24 <25`, `.node-version` 24 and `NODE_VERSION` 24 in `render.yaml`), ESM, Express, better-sqlite3, Vitest, supertest. React + Vite + Tailwind + Recharts. One deployable service (Express serves `client/dist`). No auth, no WebSockets (poll `/api/state` every 2 s), no ORM. The engine is pure and deterministic. Secrets via environment variables only. Credit every library in the README. Commit early and often (fresh-work rule).

## 9. Rulings (these resolve earlier ambiguities; the body above is already consistent with them)
- **R1 reading_state domain** is normal | watch | anomaly | missing. A null value (data_quality 'missing') gets reading_state 'missing', z_score null, and is never appended to a baseline.
- **R2 duplicates.** Timestamps are parsed and normalised to epoch ms for comparison, and stored as ISO UTC with "Z" and millisecond precision. Two null-value events with the same machine, signal and timestamp are duplicates.
- **R3 environmental machines.** Environmental readings are accepted from any machine in the zone. "The zone's first machine" is only a convention for generated data and fixtures, never a validation rule. 422 for machine/zone mismatch only.
- **R4 feed status.** One status per category with precedence missing > stale > degraded > ok.
  - missing: no event in the window, or the latest event has data_quality 'missing'. Penalty −25. It excludes stale and degraded.
  - Otherwise stale (−15) and degraded (−10) stack: status = 'stale', penalty −25 total, reasons ['stale', 'degraded'].
  - `confidence_factors` has exactly 3 entries per zone: `{category, status, penalty, reasons[], detail}`. `feeds[category].status` uses the same value.
- **R5 empty store.** as_of null; all 3 zones present; feeds `{status:'missing', reasons:['missing'], age_s:null, last_event_at:null}`; confidence_score null; alerts []; recent_events []. The UI shows "No data yet".
- **R6 evidence rows.** `contribution` = points counted NOW (0 if state is resolved or expired, or if not the strongest in its category). `peak_contribution` = points it counted while active.
- **R7 recommendations.** Match `shared/playbook.json` rules whose match_all signal_types are all present among the alert's ACTIVE conditions. Order by number of matched signals (desc), then playbook order. Dedupe identical steps. Shape: `{label, matched_rules:[{id, title, basis}], steps:[string]}`. If nothing matches, use the rule with id "generic". If the alert has no active conditions, `recommendations` = null.
- **R8 policy.** Any further gap: choose the smallest reasonable option and record it under "Assumptions" in your report. Stop only for a direct contradiction between two parts of this SPEC.
