import { useMemo, useState } from 'react';
import { formatUtcClock } from '../utils/format.js';
import ZoneCard from '../components/ZoneCard.jsx';
import NexusScene from '../components/three/NexusScene.jsx';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  getActiveCategories,
  getCategoryCounts,
} from '../components/three/threeData.js';

const POSITIONS = [
  { x: 24, y: 57 },
  { x: 52, y: 35 },
  { x: 78, y: 57 },
  { x: 54, y: 75 },
];

function Facility({ zones, alerts, onNavigate }) {
  const [selected, setSelected] = useState(null);
  const [motionOn, setMotionOn] = useState(true);
  const zone = zones.find((item) => item.zone_id === selected);
  const severity = (item) =>
    item.risk_level ||
    (item.risk_score >= 80
      ? 'critical'
      : item.risk_score >= 60
        ? 'high'
        : item.risk_score >= 40
          ? 'medium'
          : 'low');

  return (
    <section className="panel facility">
      <div className="panel-head">
        <div>
          <small>SPATIAL INTELLIGENCE</small>
          <h2>Facility overview</h2>
          <p>Explore operational zones and current risk signals.</p>
        </div>
        <div className="facility-head-actions">
          <button
            type="button"
            className="motion-toggle"
            onClick={() => setMotionOn((value) => !value)}
          >
            {motionOn ? 'Pause motion' : 'Resume motion'}
          </button>
          <button type="button" className="section-link" onClick={() => onNavigate('/facility')}>
            Explore zones ↗
          </button>
        </div>
      </div>
      <div
        className={`facility-stage ${motionOn ? 'guided-preview' : ''} ${
          selected ? 'zone-focused' : ''
        }`}
      >
        <div className="stage-grid" />
        <svg
          viewBox="0 0 760 390"
          className="facility-svg"
          role="img"
          aria-label="Illustrative isometric facility with selectable monitoring zones"
        >
          <defs>
            <linearGradient id="r" x2="1" y2="1">
              <stop stopColor="#fff" />
              <stop offset="1" stopColor="#e9e3d8" />
            </linearGradient>
            <linearGradient id="s">
              <stop stopColor="#d8d0c3" />
              <stop offset="1" stopColor="#bdb2a2" />
            </linearGradient>
          </defs>
          <ellipse cx="380" cy="320" rx="270" ry="30" fill="#9b8c75" opacity=".13" />
          <path d="M110 215 365 75 650 220 390 360Z" fill="#e5ded2" stroke="#cfc5b6" strokeWidth="2" />
          <path d="M110 215 390 360 390 378 110 233Z" fill="#c8beaf" />
          <path d="M390 360 650 220 650 238 390 378Z" fill="#b6aa99" />
          <path d="M168 210 365 105 590 220 390 330Z" fill="url(#r)" stroke="#c8c0b4" strokeWidth="2" />
          <path d="M168 210 168 254 390 371 390 330Z" fill="url(#s)" />
          <path d="M390 330 590 220 590 264 390 371Z" fill="#d0c7b9" />
          <path d="M215 187 365 107 518 185 366 266Z" fill="#f8f6f1" stroke="#c9c0b2" />
          <path d="M215 187 215 226 366 305 366 266Z" fill="#c9c0b2" />
          <path d="M366 266 518 185 518 224 366 305Z" fill="#b9b0a3" />
          <path d="M250 166 365 105 482 165 365 228Z" fill="#d5e3df" stroke="#9eb4ae" />
          <path d="M250 166 250 198 365 260 365 228Z" fill="#a9bdb7" />
          <path d="M365 228 482 165 482 197 365 260Z" fill="#8fa9a2" />
          <path d="M282 150 365 106 449 150 365 194Z" fill="#f5f3ee" stroke="#c9c0b2" />
          <path d="M282 150 282 176 365 220 365 194Z" fill="#c6bcad" />
          <path d="M365 194 449 150 449 176 365 220Z" fill="#b5aa9a" />
        </svg>
        {zones.slice(0, 4).map((item, index) => {
          const position = POSITIONS[index];
          const alert = alerts.find((entry) => entry.zone_id === item.zone_id);
          const active = item.compound_active || (item.conditions || []).length;
          return (
            <button
              key={item.zone_id}
              className={`facility-marker ${severity(item)} ${
                selected === item.zone_id ? 'selected' : ''
              }`}
              style={{ left: `${position.x}%`, top: `${position.y}%` }}
              onClick={() => setSelected(item.zone_id)}
              aria-label={`Select ${item.zone_id}, risk ${item.risk_score || 0}`}
            >
              <i />
              <b>{item.zone_id}</b>
              {active && <small>{alert ? 'OPEN' : 'SIGNAL'}</small>}
            </button>
          );
        })}
        <div className="facility-legend">
          <span>● Low</span>
          <span>● Watch</span>
          <span>● Elevated</span>
        </div>
        <div className="facility-caption">
          ● LIVE ZONE POSTURE <small>Illustrative spatial view</small>
        </div>
      </div>
      {zone && (
        <div className="zone-focus">
          <div>
            <small>{zone.zone_id} · SELECTED ZONE</small>
            <b>{zone.name || zone.zone_id}</b>
            <span>
              {(zone.conditions || []).length} active conditions · {zone.confidence_score ?? '—'}%
              telemetry confidence
            </span>
          </div>
          <strong>
            {zone.risk_score ?? 0}
            <small>RISK SCORE</small>
          </strong>
          <button aria-label="Clear selected zone" onClick={() => setSelected(null)}>
            ×
          </button>
          {alerts.find((alert) => alert.zone_id === zone.zone_id) && (
            <button
              className="dark-button"
              onClick={() =>
                onNavigate(
                  '/incidents/' + alerts.find((alert) => alert.zone_id === zone.zone_id).alert_id
                )
              }
            >
              Inspect incident ↗
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default function OverviewView({ state, loading, onNavigate }) {
  const [selectedCategory, setSelectedCategory] = useState(null);
  const zones = state?.zones || [];
  const alerts = state?.alerts || [];
  const open = alerts.filter((alert) => alert.status !== 'closed');
  const risk = Math.max(0, ...zones.map((zone) => Number(zone.risk_score) || 0));
  const atRisk = zones.filter(
    (zone) => zone.compound_active || (zone.conditions || []).length
  ).length;
  const latest = open[0];

  const activeCategories = useMemo(() => Array.from(getActiveCategories(state)), [state]);
  const categoryCounts = useMemo(() => getCategoryCounts(state), [state]);
  const selectedMeta = selectedCategory ? CATEGORY_META[selectedCategory] : null;

  if (loading && !state) {
    return (
      <div className="loading-grid" aria-busy="true" aria-label="Loading overview">
        {[1, 2, 3, 4].map((item) => (
          <i key={item} />
        ))}
      </div>
    );
  }

  return (
    <div className="overview">
      <section className="welcome">
        <div>
          <small>MONITORING WORKSPACE / OVERVIEW</small>
          <h1>
            Clarity across <em>every signal.</em>
          </h1>
          <p>Your operational picture, brought into focus.</p>
        </div>
        <div className="welcome-meta">
          <span>● Monitoring active</span>
          <small>EVENT WATERMARK · {formatUtcClock(state?.as_of)}</small>
        </div>
      </section>

      {state && state.as_of === null && (
        <div className="empty-banner">
          <div>
            <b>Your monitoring workspace is ready.</b>
            <span>
              No data yet — no synthetic events have been ingested yet. Start a scenario to bring
              the facility to life.
            </span>
          </div>
          <button className="primary-button" onClick={() => onNavigate('/simulator')}>
            Launch simulator ↗
          </button>
        </div>
      )}

      <section className="nx-overview-stage">
        <div className="nx-overview-scene-wrap">
          <NexusScene
            activeCategories={activeCategories}
            categoryCounts={categoryCounts}
            riskScore={risk}
            selectedCategory={selectedCategory}
            onSelectCategory={(category) =>
              setSelectedCategory((current) => (current === category ? null : category))
            }
            variant="compact"
            className="nx-overview-scene"
          />
          <div className="nx-overview-scene-meta">
            <span>
              <i /> {selectedMeta ? `${selectedMeta.label} selected` : 'Live compound field'}
            </span>
            <span>Drag to orbit · scroll to zoom</span>
          </div>
        </div>
        <div className="nx-overview-cats">
          {CATEGORY_ORDER.map((category) => {
            const meta = CATEGORY_META[category];
            const isActive = activeCategories.includes(category);
            return (
              <button
                key={category}
                type="button"
                className={`nx-overview-cat ${selectedCategory === category ? 'is-selected' : ''} ${
                  isActive ? 'is-active' : ''
                }`}
                onClick={() =>
                  setSelectedCategory((current) => (current === category ? null : category))
                }
              >
                <span style={{ background: meta.color }} />
                <div>
                  <small>{meta.label.toUpperCase()}</small>
                  <b>{String(categoryCounts[category] || 0).padStart(2, '0')} events</b>
                </div>
                <i>{isActive ? 'Active' : 'Idle'}</i>
              </button>
            );
          })}
        </div>
      </section>

      <section className="overview-grid">
        <div className="metrics">
          <article className="metric-card primary-metric">
            <div>
              <small>OVERALL RISK</small>
              <span>◉</span>
            </div>
            <strong>
              {state?.as_of ? risk : '—'}
              <i>/100</i>
            </strong>
            <p>
              <b
                className={
                  risk >= 80 ? 'critical' : risk >= 60 ? 'high' : risk >= 40 ? 'medium' : ''
                }
              />
              {risk >= 80
                ? 'Critical posture'
                : risk >= 60
                  ? 'High posture'
                  : risk >= 40
                    ? 'Elevated posture'
                    : 'Within low-risk range'}
            </p>
            <small>Highest zone score · confidence is separate</small>
          </article>
          <article className="metric-card">
            <div>
              <small>ACTIVE INCIDENTS</small>
              <span>◎</span>
            </div>
            <strong>{String(open.length).padStart(2, '0')}</strong>
            <p>
              {open.length ? 'Requires supervisor attention' : 'No open incidents'}
              <button onClick={() => onNavigate('/incidents')}>View all ↗</button>
            </p>
          </article>
          <article className="metric-card">
            <div>
              <small>ZONES AT RISK</small>
              <span>⌖</span>
            </div>
            <strong>
              {String(atRisk).padStart(2, '0')}
              <i>/{String(zones.length).padStart(2, '0')}</i>
            </strong>
            <p>Zones with active conditions</p>
          </article>
        </div>
        <Facility zones={zones} alerts={open} onNavigate={onNavigate} />
      </section>

      <section className="lower-grid">
        <article className="intelligence-card">
          <div className="orbit">
            <i />
            <i />
            <i />
            <b>✳</b>
          </div>
          <small>NEXUS INTELLIGENCE BRIEF</small>
          <h2>
            {latest
              ? 'A compound event needs attention.'
              : 'Understand the pattern, not just the signal.'}
          </h2>
          <p>
            {latest
              ? `${latest.zone_id} has an open ${latest.risk_level || 'risk'} incident. Review its contributing categories and timestamped evidence before deciding on the next step.`
              : 'NEXUS evaluates equipment, activity and environmental conditions within each zone. When multiple categories overlap, the system surfaces explainable compound risk.'}
          </p>
          <button
            onClick={() =>
              latest ? onNavigate('/incidents/' + latest.alert_id) : onNavigate('/simulator')
            }
          >
            {latest ? 'Review incident' : 'Explore a scenario'} ↗
          </button>
          <div className="signal-count">
            <small>DETECTION MODEL</small>
            <b>3</b>
            <span>signal dimensions</span>
            <i>Equipment · Activity · Environment</i>
          </div>
        </article>

        <section className="panel recent-panel">
          <div className="panel-head">
            <div>
              <small>SUPERVISOR WORKSPACE</small>
              <h2>Recent incidents</h2>
            </div>
            <button className="section-link" onClick={() => onNavigate('/incidents')}>
              View all ↗
            </button>
          </div>
          {!open.length ? (
            <div className="all-clear">
              <b>✳</b>
              <strong>All clear for now</strong>
              <p>No open incidents are awaiting supervisor action.</p>
            </div>
          ) : (
            open.slice(0, 4).map((alert) => (
              <button
                className="incident-row"
                key={alert.alert_id}
                onClick={() => onNavigate('/incidents/' + alert.alert_id)}
              >
                <i className={alert.risk_level || 'low'} />
                <span>
                  <b>
                    {alert.zone_id} <small>{alert.alert_id}</small>
                  </b>
                  <em>
                    {alert.compound_active
                      ? 'Compound · ' + (alert.categories || []).join(' + ')
                      : 'No longer compound · awaiting closure'}
                  </em>
                </span>
                <strong>
                  {alert.risk_score}
                  <small>RISK</small>
                </strong>
                ↗
              </button>
            ))
          )}
          <footer>
            SIMULATED DATA <span>Supervisor review required · No automatic closure</span>
          </footer>
        </section>
      </section>

      <section className="zone-section">
        <div className="section-title">
          <div>
            <small>ZONE MONITORING</small>
            <h2>Operational signals</h2>
          </div>
          <span>{zones.length} monitored zones</span>
        </div>
        <div className="zone-grid">
          {zones.map((zone) => (
            <button
              className="zone-card"
              key={zone.zone_id}
              onClick={() => {
                const alert = open.find((entry) => entry.zone_id === zone.zone_id);
                if (alert) onNavigate('/incidents/' + alert.alert_id);
              }}
            >
              <div>
                <b>{zone.zone_id}</b>
                <i className={zone.risk_level || 'low'}>{zone.risk_level || 'low'}</i>
              </div>
              <span>{zone.name || zone.zone_id}</span>
              <div className="progress">
                <i style={{ width: Math.min(100, Math.max(0, zone.risk_score || 0)) + '%' }} />
              </div>
              <footer>
                {(zone.conditions || []).length} active conditions
                <b>
                  {zone.risk_score ?? 0}
                  <small>/100</small>
                </b>
              </footer>
            </button>
          ))}
        </div>
      </section>

      <details className="telemetry-details">
        <summary>Detailed zone telemetry and evidence</summary>
        <div className="telemetry-grid">
          {zones.map((zone) => (
            <ZoneCard
              key={zone.zone_id}
              zone={zone}
              asOf={state?.as_of}
              openAlert={open.find((alert) => alert.zone_id === zone.zone_id) || null}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </details>
    </div>
  );
}
