# Compound Risk Monitor
**Live demo:** https://compound-risk-monitor.onrender.com (free instance: the first load after idle can take about 50 seconds)
> **SIMULATED DATA · SYNTHETIC EVENTS**  
> All telemetry, baselines, zones, and alerts in this application are synthetic and generated for demonstration purposes only. This system never controls machinery, and co-occurrence of abnormal signals warrants inspection rather than establishing causation.

## Overview

Monorepo scaffold for the Compound Risk Monitor (HackStack Round II · AI-01). See [`docs/SPEC.md`](docs/SPEC.md) for the full specification.

## Running Locally

### Install

The root [`.npmrc`](.npmrc) sets `ignore-scripts=true` deliberately: `better-sqlite3` ships prebuilt native binaries, so `npm install` / `npm ci` does not need `node-gyp` or a C++ build toolchain. Explicit lifecycle scripts (`npm start`, `npm test`, `npm run build`) still run normally.

- Development (Express API on `:3000` + Vite dev server on `:5173` with `/api` proxy): `npm run dev`
- Deploy / CI order: `npm ci` → `npm run build` → `npm start` (Express serves `client/dist`)
- Test suites (`server` + `client`): `npm test` (works on a fresh clone without running `npm run build` first)
- Live E2E check against a running server (`BASE_URL`, defaults to `http://localhost:3000`): `npm run verify:live`

## Deploy on Render

### Deploy Checklist

1. Make sure the GitHub repository visibility is **Public**.
2. Create a new **Blueprint** in Render connected to the repo (applies [`render.yaml`](render.yaml)).
3. Once live, verify all endpoints against the deployed URL:
   ```powershell
   $env:BASE_URL="https://your-app.onrender.com"; npm run verify:live
   ```

This repository includes [`render.yaml`](render.yaml) and [`.node-version`](.node-version) for deploying a single combined Express + static Vite web service on Render:

1. Push the repository to GitHub, then create a new **Blueprint** (or **Web Service**) in Render connected to the repo.
2. Render uses [`render.yaml`](render.yaml):
   - **Runtime**: `node`
   - **Build command**: `npm ci && npm run build`
   - **Start command**: `npm start` (Express binds `0.0.0.0` on `process.env.PORT` and serves `client/dist`)
   - **Health check path**: `/api/health`
3. **Environment variables** configured in `render.yaml`:
   - `NODE_VERSION=24` (matches `engines.node >=24 <25` and `.node-version`)
   - `ENABLE_RESET=true`
   - `DB_PATH=./data/app.db`
4. **Free-tier cold starts & persistence**: On Render's free tier, inactive services spin down and the first request after idle typically takes **30–60 seconds** to wake up. Because no persistent disk is attached, SQLite data resets whenever the service restarts or redeploys.

## Honest Limits

- **Single shared demo state; concurrent users interfere.** `POST /api/simulator/start` resets the shared SQLite store for all connected clients/tabs, and there is no multi-tenant isolation or authentication.
- All telemetry, baselines, and playbooks are synthetic/illustrative (`SIMULATED DATA · SYNTHETIC EVENTS`).

## Stack & Credits

| Name | Purpose | Licence |
|---|---|---|
| Node.js | JavaScript runtime (ESM, Node 20+) | MIT |
| Express | HTTP API server and static bundle hosting | MIT |
| better-sqlite3 | Synchronous SQLite persistence | MIT |
| Vitest | Unit and integration test runner | MIT |
| supertest | HTTP API integration testing | MIT |
| React | Component-based UI library | MIT |
| React DOM | React DOM and server rendering | MIT |
| Vite | Frontend dev server and production bundler | MIT |
| @vitejs/plugin-react | Vite React JSX transform plugin | MIT |
| Tailwind CSS | Utility-first CSS framework | MIT |
| @tailwindcss/vite | Tailwind CSS v4 Vite integration | MIT |
| Recharts | Declarative React charting library | MIT |
