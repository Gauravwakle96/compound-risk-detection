import { useEffect, useState } from 'react';
import ZoneCard from '../components/ZoneCard.jsx';
import FacilityScene from '../components/three/FacilityScene.jsx';

export default function FacilityView({ state, onNavigate }) {
  const zones = state?.zones || [];
  const alerts = state?.alerts || [];
  const [selected, setSelected] = useState(zones[0]?.zone_id || null);
  const [guided, setGuided] = useState(false);

  const zone = zones.find((item) => item.zone_id === selected);

  useEffect(() => {
    if (!selected && zones.length) setSelected(zones[0].zone_id);
  }, [selected, zones]);

  useEffect(() => {
    if (!guided || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    if (!zones.length) return undefined;
    let index = Math.max(0, zones.findIndex((item) => item.zone_id === selected));
    const id = setInterval(() => {
      index = (index + 1) % zones.length;
      setSelected(zones[index].zone_id);
    }, 2600);
    return () => clearInterval(id);
  }, [guided, zones, selected]);

  return (
    <div className="screen-page">
      <section className="screen-hero">
        <div>
          <small>SPATIAL INTELLIGENCE / FACILITY</small>
          <h1>
            Know where <em>it matters.</em>
          </h1>
          <p>Move from facility-wide posture to zone-level evidence.</p>
        </div>
        <div className="hero-aside">
          <span>MONITORED ZONES</span>
          <b>{zones.length.toString().padStart(2, '0')}</b>
          <small>Live state from the monitoring API</small>
        </div>
      </section>

      <section className="facility-full panel">
        <div className="panel-head">
          <div>
            <small>3D FACILITY MODEL</small>
            <h2>Operational footprint</h2>
            <p>
              Live 3D spatial model. Drag to orbit, scroll to zoom, and click a zone to inspect its
              evidence.
            </p>
          </div>
          <span className="facility-live">
            <i /> STATE SYNCHRONISED
          </span>
        </div>

        <div className="nx-facility-stage">
          <FacilityScene zones={zones} selectedZone={selected} onSelectZone={setSelected} />
          <div className="nx-facility-hud">
            <span>3D MODEL · INTERACTIVE</span>
            <span>Click a zone · drag to orbit · scroll to zoom</span>
          </div>
          <div className="nx-facility-legend">
            <span>
              <i className="low" /> Low
            </span>
            <span>
              <i className="medium" /> Elevated
            </span>
            <span>
              <i className="high" /> High
            </span>
            <span>
              <i className="critical" /> Critical
            </span>
          </div>
          <div className="facility-camera-controls">
            <button type="button" className={guided ? 'active' : ''} onClick={() => setGuided((value) => !value)}>
              {guided ? 'Pause guided tour' : 'Guided tour'}
            </button>
            <button
              type="button"
              onClick={() => {
                setGuided(false);
                setSelected(zones[0]?.zone_id || null);
              }}
            >
              Reset view
            </button>
          </div>
        </div>
      </section>

      <div className="facility-lower">
        <section className="facility-zone-list panel">
          <div className="panel-head">
            <div>
              <small>ZONE DIRECTORY</small>
              <h2>Monitored zones</h2>
            </div>
            <span>{zones.length} zones</span>
          </div>
          {zones.map((item) => (
            <button
              key={item.zone_id}
              className={`facility-zone-row ${selected === item.zone_id ? 'active' : ''}`}
              onClick={() => setSelected(item.zone_id)}
            >
              <span className={`zone-severity ${item.risk_level || 'low'}`} />
              <span>
                <b>{item.zone_id}</b>
                <small>{item.name}</small>
              </span>
              <strong>
                {item.risk_score ?? 0}
                <small>/100</small>
              </strong>
              <span>↗</span>
            </button>
          ))}
        </section>

        <section className="facility-detail">
          {zone ? (
            <>
              <div className="facility-detail-head">
                <small>ZONE INSPECTION</small>
                <h2>{zone.name}</h2>
                <p>{zone.zone_id} · Current zone posture</p>
              </div>
              <ZoneCard
                zone={zone}
                asOf={state?.as_of}
                openAlert={
                  alerts.find(
                    (alert) => alert.zone_id === zone.zone_id && alert.status !== 'closed'
                  ) || null
                }
                onNavigate={onNavigate}
              />
            </>
          ) : (
            <div className="empty-screen">No zones are available.</div>
          )}
        </section>
      </div>
    </div>
  );
}
