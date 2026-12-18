# NEXUS UI/UX implementation

This build applies the agreed NEXUS visual direction to the existing Compound Risk Monitor project.

## Included experience

- Cinematic landing page with warm-luxury identity, glass/brushed-metal-inspired CSS artwork, pointer parallax, reduced-motion control, and opt-in ambient tone.
- Expandable floating navigation with responsive mobile dock.
- Overview with executive KPIs, guided facility preview, selectable risk markers, intelligence brief, incident summary, and expandable detailed telemetry.
- Risk Intelligence with category constellation, detected-vs-all signal view, selectable evidence timeline, detected compound-event preview, and investigation handoff.
- Facility with selectable zone directory, detailed ZoneCard evidence, guided camera movement, orbit and zoom controls.
- Incidents with editorial introduction and the existing evidence timeline, incident detail, and supervisor lifecycle actions.
- Simulator with scenario studio introduction, signal-theatre visualization, real-time auto-play/pause/step controls, replay, and local step-history review.
- Editorial Analytics using the current state snapshot and existing score-composition chart.
- Premium executive report with browser print/export.
- Four-chapter guided product demo.
- Warm ivory, graphite, burnt-orange and semantic risk palette; Space Grotesk, DM Sans and IBM Plex Mono typography; responsive and reduced-motion styling.
- Optional alert sound cues are muted by default.

## Data integrity notes

- Existing server routes, database, anomaly/correlation engine, simulator scenarios, API calls and supervisor workflow are retained.
- Facility artwork is illustrative, not a surveyed facility plan. Zone markers are positioned as a visual aid.
- Dashboard values and report content are derived from the current API state; no demo KPI values have been hardcoded.
- Co-occurrence is described as correlation, not causation.
- Risk score and telemetry confidence remain separate.
- Simulator history review is a local review of returned step outcomes; it does not rewind or roll back server state. Replay starts the scenario again through the existing API.

## Run locally

The repository declares Node.js 24.x. Use Node 24, then from the project root:

```bash
npm ci
npm run dev
```

Run the existing test suite with:

```bash
npm test
```

Create a production client build with:

```bash
npm run build
```

## Validation status

The source changes were packaged. A production build and test run could not be completed in the editing environment because its installed Node version is 22.x while the project requires Node 24.x, and dependency installation did not complete. Please run the commands above in a Node 24 environment before deployment.
