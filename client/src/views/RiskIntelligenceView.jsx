import { useMemo, useState } from 'react';
import { formatSignalLabel, formatUtcClock } from '../utils/format.js';
import NexusScene from '../components/three/NexusScene.jsx';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  getActiveCategories,
  getCategoryCounts,
} from '../components/three/threeData.js';

const CAT_LABEL = {
  equipment: 'Equipment',
  activity: 'Activity',
  environmental: 'Environment',
};
const CAT_COLOR = {
  equipment: '#c05c2d',
  activity: '#4f74a3',
  environmental: '#3f7f66',
};

export default function RiskIntelligenceView({ state, onNavigate }) {
  const [selected, setSelected] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedAlertId, setSelectedAlertId] = useState(null);
  const [mode, setMode] = useState('detected');

  const events = state?.recent_events || [];
  const zones = state?.zones || [];
  const alerts = state?.alerts || [];
  const evidence = useMemo(() => events.map((event, index) => ({ ...event, idx: index + 1 })), [events]);
  const detected = alerts.filter((alert) => alert.compound_active && alert.status !== 'closed');
  const detectedCategories = new Set(detected.flatMap((alert) => alert.categories || []));
  const chosen = selected ? evidence.find((event) => event.event_id === selected) : null;
  const selectedAlert = detected.find((alert) => alert.alert_id === selectedAlertId);
  const counts = CATEGORY_ORDER.map((key) => ({
    key,
    label: CAT_LABEL[key],
    count: events.filter((event) => event.category === key).length,
  }));
  const riskScore = zones.reduce((max, zone) => Math.max(max, Number(zone.risk_score) || 0), 0);
  const activeCategories = useMemo(() => Array.from(getActiveCategories(state)), [state]);
  const categoryCounts = useMemo(() => getCategoryCounts(state), [state]);

  const handleCategorySelect = (category) => {
    setSelectedCategory((current) => (current === category ? null : category));
    setSelected(null);
  };

  return (
    <div className="screen-page">
      <section className="screen-hero">
        <div>
          <small>INTELLIGENCE / CORRELATION MAP</small>
          <h1>
            See the <em>connections.</em>
          </h1>
          <p>Explore how signals co-occur across monitored zones and the active correlation window.</p>
        </div>
        <div className="hero-aside">
          <span>ACTIVE WINDOW</span>
          <b>{state?.config?.window_minutes ?? 30} min</b>
          <small>Same-zone temporal correlation</small>
        </div>
      </section>

      <div className="intelligence-summary">
        {counts.map((count) => (
          <div key={count.key}>
            <span className="category-dot" style={{ background: CAT_COLOR[count.key] }} />
            <small>{count.label}</small>
            <b>{count.count.toString().padStart(2, '0')}</b>
            <span>recent events</span>
          </div>
        ))}
      </div>

      <section className="panel constellation-panel">
        <div className="panel-head">
          <div>
            <small>RELATIONSHIP EXPLORER</small>
            <h2>Signal constellation</h2>
            <p>Drag the 3D scene to orbit. Select a category node or list item to trace its evidence.</p>
          </div>
          <div className="segmented">
            <button className={mode === 'detected' ? 'selected' : ''} onClick={() => setMode('detected')}>
              Detected
            </button>
            <button className={mode === 'all' ? 'selected' : ''} onClick={() => setMode('all')}>
              All signals
            </button>
          </div>
        </div>

        <div className="nx-constellation-wrap">
          <div className="nx-constellation-stage">
            <NexusScene
              activeCategories={activeCategories}
              categoryCounts={categoryCounts}
              riskScore={riskScore}
              selectedCategory={selectedCategory}
              onSelectCategory={handleCategorySelect}
              variant="compact"
              className="nx-constellation-scene"
            />
            <span className="nx-stage-label">3D CORRELATION FIELD · DRAG TO ORBIT</span>
          </div>
          <div className="constellation-side">
            {CATEGORY_ORDER.map((category, index) => {
              const eventsInCategory = events.filter((event) => event.category === category);
              return (
                <button
                  type="button"
                  key={category}
                  className={`constellation-category cat-${index} ${
                    selectedCategory === category ? 'category-selected' : ''
                  }`}
                  onClick={() => handleCategorySelect(category)}
                >
                  <span className="constellation-node" style={{ '--node-color': CAT_COLOR[category] }} />
                  <strong>{CAT_LABEL[category]}</strong>
                  <small>{eventsInCategory.length} events · select</small>
                </button>
              );
            })}
            <div className="constellation-events">
              {(mode === 'detected'
                ? events.filter((event) => detected.some((alert) => alert.zone_id === event.zone_id))
                : events
              )
                .slice(0, 6)
                .map((event) => (
                  <button
                    key={event.event_id}
                    className={selected === event.event_id ? 'chosen' : ''}
                    onClick={() => {
                      setSelected(event.event_id);
                      setSelectedCategory(event.category);
                    }}
                  >
                    <i style={{ background: CAT_COLOR[event.category] }} />
                    <span>{formatSignalLabel(event.signal_type)}</span>
                    <small>{event.zone_id}</small>
                  </button>
                ))}
            </div>
          </div>
        </div>
        <div className="constellation-legend">
          <span>
            <i className="detected-dot" /> Detected co-occurrence
          </span>
          <span>
            <i className="possible-dot" /> Signal category
          </span>
          <span>Co-occurrence indicates correlation, not causation.</span>
        </div>
      </section>

      {detected.length > 0 && (
        <section className="detected-event-strip">
          <div>
            <small>DETECTED COMPOUND EVENTS</small>
            <b>Choose an event to investigate</b>
          </div>
          {detected.map((alert) => (
            <button
              key={alert.alert_id}
              className={selectedAlertId === alert.alert_id ? 'active' : ''}
              onClick={() => setSelectedAlertId(alert.alert_id)}
            >
              <span>{alert.zone_id}</span>
              <strong>
                {alert.risk_score}
                <small>/100</small>
              </strong>
              <i>{alert.risk_level}</i>
            </button>
          ))}
        </section>
      )}

      {selectedAlert && (
        <aside className="risk-investigation-panel">
          <div>
            <small>INVESTIGATION PREVIEW · {selectedAlert.alert_id}</small>
            <h2>{selectedAlert.zone_id} compound event</h2>
            <p>
              {(selectedAlert.categories || []).join(' + ')} ·{' '}
              {formatUtcClock(selectedAlert.updated_asof || selectedAlert.created_asof)}
            </p>
          </div>
          <div>
            <b>{selectedAlert.risk_score}</b>
            <small>RISK SCORE</small>
          </div>
          <div>
            <b>{selectedAlert.confidence_score ?? '—'}%</b>
            <small>TELEMETRY CONFIDENCE</small>
          </div>
          <button
            className="primary-button"
            onClick={() => onNavigate(`/incidents/${selectedAlert.alert_id}`)}
          >
            Open investigation ↗
          </button>
          <button className="clear-investigation" onClick={() => setSelectedAlertId(null)}>
            ×
          </button>
        </aside>
      )}

      <section className="panel intelligence-timeline">
        <div className="panel-head">
          <div>
            <small>EVENT SEQUENCE</small>
            <h2>Evidence timeline</h2>
            <p>Events are ordered by timestamp; selecting one highlights its zone.</p>
          </div>
          <span className="timeline-watermark">{formatUtcClock(state?.as_of)}</span>
        </div>
        {!evidence.length ? (
          <div className="empty-screen">
            No recent events are available yet. Run a simulator scenario to populate the timeline.
          </div>
        ) : (
          <div className="timeline-list">
            {evidence.map((event) => (
              <button
                key={event.event_id}
                className={`timeline-event ${selected === event.event_id ? 'active' : ''} ${
                  selectedCategory === event.category ? 'category-highlight' : ''
                }`}
                onClick={() => {
                  setSelected(event.event_id);
                  setSelectedCategory(event.category);
                }}
              >
                <span className="timeline-track">
                  <i style={{ background: CAT_COLOR[event.category] }} />
                </span>
                <span className="timeline-copy">
                  <b>{formatSignalLabel(event.signal_type)}</b>
                  <small>
                    {event.zone_id} · {event.machine_id} · {CAT_LABEL[event.category]}
                  </small>
                </span>
                <span className="timeline-value">
                  {event.value} {event.unit}
                </span>
                <time>{formatUtcClock(event.timestamp)}</time>
              </button>
            ))}
          </div>
        )}
      </section>

      {chosen && (
        <section className="selection-detail">
          <div>
            <small>SELECTED EVIDENCE · {chosen.event_id}</small>
            <h2>{formatSignalLabel(chosen.signal_type)}</h2>
            <p>
              {chosen.zone_id} · {chosen.machine_id} · {CAT_LABEL[chosen.category]}
            </p>
          </div>
          <div>
            <b>
              {chosen.value} {chosen.unit}
            </b>
            <small>OBSERVED VALUE</small>
          </div>
          <div>
            <b>{chosen.z_score ?? '—'}</b>
            <small>Z-SCORE</small>
          </div>
          <button
            onClick={() => {
              setSelected(null);
              setSelectedCategory(null);
            }}
          >
            Clear selection ×
          </button>
        </section>
      )}

      <section className="zone-correlation-grid">
        {zones.map((zone) => {
          const alert = alerts.find(
            (entry) => entry.zone_id === zone.zone_id && entry.status !== 'closed'
          );
          return (
            <button
              key={zone.zone_id}
              className="correlation-zone"
              onClick={() => alert && onNavigate(`/incidents/${alert.alert_id}`)}
            >
              <small>{zone.zone_id}</small>
              <b>{zone.name}</b>
              <span>{(zone.conditions || []).length} active conditions</span>
              <strong>
                {zone.risk_score ?? 0}
                <small>/100</small>
              </strong>
              <i className={zone.compound_active ? 'is-detected' : 'is-possible'}>
                {zone.compound_active ? 'Detected compound' : 'No compound detected'}
              </i>
            </button>
          );
        })}
      </section>
    </div>
  );
}
