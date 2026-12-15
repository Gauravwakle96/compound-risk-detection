# Demo Script — Compound Risk Monitor

**Target runtime:** 2:50 (hard limit 3:00)  
**Live app:** https://compound-risk-monitor.onrender.com

**How to use this script**
- The "Say" lines are written to be spoken (about 280 words, roughly 1:55 of speech). The rest of the time is clicking and navigating, so do not add words.
- Use **Auto-play** for the setup steps of a scenario and **Step** only for the moments you narrate.
- Labels below match the on-screen buttons: **Start Scenario** (becomes **Restart** once started) / **Step** / **Auto-play** (top bar), **Inspect incident**, **Window**, **Acknowledge**, **Close Incident**, **Confirm Close**. Note: **Step** and **Auto-play** stay disabled on a newly selected scenario card until you click **Start Scenario**.
- Scenario 5 (stale and degraded data) is not in the video. It is covered in one sentence in Beat 3 and in the README.

---

## Beats

### 0:00–0:15 · The problem
- **Screen:** **Overview**. Point at the **SIMULATED DATA · SYNTHETIC EVENTS** badge and the three zone cards (the page shows **No data yet** right after a restart, which is expected).
- **Say:** "Factories drown in single-sensor alarms, yet the real danger is when moderate problems pile up in the same place: a machine vibrating, maintenance overdue, the room overheating. This is Compound Risk Monitor, running on synthetic data."

### 0:15–0:35 · Scenario 1 — separate zones
- **Screen:** **Simulator** → card **1 · Separate zones** (already started in pre-flight, or click **Start Scenario**) → **Auto-play**. When it reaches `Step 3 / 3` (~4.5 s), click **Overview**.
- **Say:** "Three abnormal readings in three different zones. Each is flagged, but none becomes an alert, because nothing combines. Zones never mix."
- **Check on screen:** **Open Incidents** `0`; three zone cards at risk `30` / `25` / `30`, all `RISK LOW`.

### 0:35–1:20 · Scenario 2 — the combined zone (the core of the demo)
- **Screen:** **Simulator** → card **2 · Combined zone** → **Start Scenario** → **Step** three times:
  - Step 1 (`#0`, vibration): no alert.
  - Step 2 (`#1`, maintenance overdue): **Incident created**, risk `70` `HIGH`, confidence `75%`.
  - Step 3 (`#2`, ambient heat): **Incident updated**, `70 → 100` `CRITICAL`, confidence `100%`.
  - Click **Inspect incident**. Scroll top to bottom: **Assessment Explanation** → **Evidence Timeline** → **Confidence Factors** & **Playbook Guidance**.
- **Say:** "Now the same signals in one zone. Vibration alone: low risk, no alert. Add overdue maintenance and two categories overlap: an alert appears at 70, with confidence 75 because the environmental feed is still missing. Add the heat reading and the same alert rises to 100, critical, confidence 100. Open the incident: a plain explanation that says co-occurred, never caused; the evidence on a timeline; why confidence is what it is, since missing, stale or degraded feeds lower confidence, never risk; and inspection steps from an illustrative playbook."

### 1:20–1:50 · Scenario 3 — the condition clears
- **Screen:** **Simulator** → card **3 · Condition resolved** → **Start Scenario** → **Auto-play** (~6 s for 4 steps). Click **Inspect incident** on Step `#3`. Point at the green **Resolved** chip. Change **Window** from `30 min` to `5 min` and point at the **Expired** chips and the `Window start (-5m)` marker on the timeline.
- **Say:** "Heat clears. The same alert is reassessed down to 70, and that evidence is marked resolved, not deleted. I can also shrink the correlation window to five minutes: older evidence expires, and the alert stays open for a supervisor to close."

### 1:50–2:10 · Scenario 4 — busy but safe
- **Screen:** **Simulator** → card **4 · Benign high activity** → **Start Scenario** → **Auto-play** (~6 s) → **Overview**. Point at `ZONE_A`'s **Watch Readings (2)**.
- **Say:** "A busy but safe shift: high load, many workers. Two readings are statistically unusual but inside safe limits, so they appear as watch items, unscored. No alert."

### 2:10–2:35 · Scenario 6 — late and duplicate data
- **Screen:** **Simulator** → card **6 · Late and duplicate events** → **Start Scenario** → **Step** four times. On step 3 (`#2`) point at **Accepted (Late)** and the risk change `75 → 100`. On step 4 (`#3`) point at **Duplicate ignored (HTTP 409)**. Click **Inspect incident** (on `#2` right below `#3`).
- **Say:** "Data is messy. A late event arrives three minutes after newer data, and the same alert is raised retroactively from 75 to 100. A duplicate of that event is rejected without changing anything."

### 2:35–2:50 · Close the incident and limits
- **Screen:** On the incident page: **Acknowledge** → **Close Incident** → **Confirm Close**. Point briefly at **Incident History**.
- **Say:** "Supervisors acknowledge and explicitly close incidents; nothing closes itself. Everything here is synthetic and thresholds are illustrative. Next we would connect real sensors and calibrate with safety engineers."

---

## If you run over 3:00
Cut in this order: (1) Scenario 4, (2) the window change in Scenario 3, (3) the explanation scroll in Scenario 2 (keep only the explanation and the confidence factors).

## Pre-flight checklist (do this 3 minutes before recording)
- [ ] Open the live URL so the free instance is awake (the first load can take 30–60 seconds).
- [ ] On **Simulator**, select **1 · Separate zones** and click **Start Scenario** (or **Restart** if already started) so the shared database is clean (`Step 0 / 3`), then click **Overview**.
- [ ] **Window** selector shows `30 min`.
- [ ] Browser zoom `100%`, window at `1920×1080` or `1366×768`. Close other tabs.
- [ ] Do Not Disturb on, microphone tested.
- [ ] Do one full dry run with a stopwatch before the real take.
