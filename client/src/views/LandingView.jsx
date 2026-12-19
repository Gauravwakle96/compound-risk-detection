import { useEffect, useMemo, useRef, useState } from 'react';
import NexusScene from '../components/three/NexusScene.jsx';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  getActiveCategories,
  getCategoryCounts,
  getZoneRisk,
} from '../components/three/threeData.js';

const CAPABILITIES = [
  { key: 'all', label: 'All' },
  { key: 'uiux', label: 'UI · UX' },
  { key: 'animation', label: 'Animation' },
  { key: 'interactions', label: 'Interactions' },
  { key: 'cms', label: 'Data · CMS' },
];

const MODULES = [
  {
    key: 'uiux',
    label: 'UI · UX',
    index: '01',
    title: 'Interfaces that make risk legible in a glance.',
    body: 'An editorial design system built on warm ivory, graphite and burnt orange. Every surface, label and state is designed to keep a supervisor oriented under pressure.',
    tags: ['Design tokens', 'Typography', 'Contrast', 'Responsive grid'],
    stat: '3 signal dimensions · 1 clear picture',
  },
  {
    key: 'animation',
    label: 'Animation',
    index: '02',
    title: 'Motion that carries meaning, not decoration.',
    body: 'Real-time 3D scenes, orbital field choreography and reactive particles respond to the live API state. When risk rises, the environment responds with it.',
    tags: ['WebGL scenes', 'Reactive particles', 'Camera orbit', 'Reduced-motion aware'],
    stat: '60fps · WebGL + CSS choreography',
  },
  {
    key: 'interactions',
    label: 'Interactions',
    index: '03',
    title: 'Every control is a first-class interaction.',
    body: 'Drag to orbit, scroll to zoom, click a node to trace its evidence. Category filters, guided tours, simulation playback and incident workflows all respond instantly.',
    tags: ['Drag & orbit', 'Click-to-trace', 'Keyboard paths', 'Live filtering'],
    stat: 'Every button wired to real state',
  },
  {
    key: 'cms',
    label: 'Data · CMS',
    index: '04',
    title: 'Live operational data behind every pixel.',
    body: 'The experience is not a static showcase. Zones, incidents, evidence timelines, confidence and correlation windows stream from the monitoring API and re-render in real time.',
    tags: ['Live API state', 'Explainable evidence', 'Scenario simulator', 'Executive reports'],
    stat: '2s polling · full audit trail',
  },
];

function useInView(options = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, ...options }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, inView];
}

function Reveal({ children, className = '', delay = 0 }) {
  const [ref, inView] = useInView();
  return (
    <div
      ref={ref}
      className={`nx-reveal ${inView ? 'is-visible' : ''} ${className}`}
      style={{ '--reveal-delay': `${delay}ms` }}
    >
      {children}
    </div>
  );
}

export default function LandingView({ onEnter, onDemo, state = null }) {
  const [sound, setSound] = useState(false);
  const [motion, setMotion] = useState(true);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [activeTab, setActiveTab] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [scrollY, setScrollY] = useState(0);
  const audioRef = useRef(null);

  const activeCategories = useMemo(
    () => Array.from(getActiveCategories(state)),
    [state]
  );
  const categoryCounts = useMemo(() => getCategoryCounts(state), [state]);
  const zones = useMemo(() => getZoneRisk(state), [state]);
  const riskScore = zones.reduce((max, zone) => Math.max(max, zone.score), 0);
  const openAlerts = (state?.alerts || []).filter((alert) => alert.status !== 'closed');
  const events = state?.recent_events || [];
  const isLive = Boolean(state?.as_of);

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) setMotion(false);
  }, []);

  useEffect(() => {
    if (!sound) return undefined;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return undefined;
    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    gain.gain.value = 0.005;
    gain.connect(ctx.destination);
    const low = ctx.createOscillator();
    const fifth = ctx.createOscillator();
    low.type = 'sine';
    fifth.type = 'sine';
    low.frequency.value = 110;
    fifth.frequency.value = 164.81;
    low.connect(gain);
    fifth.connect(gain);
    low.start();
    fifth.start();
    ctx.resume?.();
    audioRef.current = ctx;
    return () => {
      low.stop();
      fifth.stop();
      ctx.close();
      audioRef.current = null;
    };
  }, [sound]);

  useEffect(() => {
    if (!motion) return undefined;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setScrollY(window.scrollY));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [motion]);

  const handleHeroPointer = (event) => {
    if (!motion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: (event.clientX - rect.left) / rect.width - 0.5,
      y: (event.clientY - rect.top) / rect.height - 0.5,
    });
  };

  const visibleModules =
    activeTab === 'all' ? MODULES : MODULES.filter((module) => module.key === activeTab);
  const heroParallax = motion ? Math.min(scrollY, 700) * 0.12 : 0;
  const selectedMeta = selectedCategory ? CATEGORY_META[selectedCategory] : null;
  const selectedCount = selectedCategory ? categoryCounts[selectedCategory] || 0 : 0;
  const selectedEvents = selectedCategory
    ? events.filter((event) => event.category === selectedCategory).slice(0, 4)
    : [];

  return (
    <div className={`landing nx-landing ${motion ? 'motion-on' : ''}`}>
      <div className="landing-grain" />
      <div className="nx-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <header className="nx-nav">
        <div className="nx-brand">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          <b>NEXUS</b>
          <small>COMPOUND RISK INTELLIGENCE</small>
        </div>
        <nav className="nx-nav-links" aria-label="Landing sections">
          <a href="#approach">Approach</a>
          <a href="#capabilities">Capabilities</a>
          <a href="#categories">Signal dimensions</a>
          <a href="#live">Live state</a>
        </nav>
        <div className="nx-nav-actions">
          <button
            type="button"
            className={`nx-chip-button ${sound ? 'is-on' : ''}`}
            onClick={() => setSound((value) => !value)}
            aria-pressed={sound}
          >
            <i />
            {sound ? 'Ambient on' : 'Ambient off'}
          </button>
          <button
            type="button"
            className={`nx-chip-button ${motion ? 'is-on' : ''}`}
            onClick={() => setMotion((value) => !value)}
            aria-pressed={motion}
          >
            <i />
            {motion ? 'Motion on' : 'Reduced'}
          </button>
          <button type="button" className="nx-nav-enter" onClick={onEnter}>
            Enter platform <span>↗</span>
          </button>
        </div>
      </header>

      <main>
        <section
          className="nx-hero"
          onMouseMove={handleHeroPointer}
          onMouseLeave={() => setPointer({ x: 0, y: 0 })}
        >
          <div
            className="nx-hero-copy"
            style={{
              transform: motion
                ? `translate3d(${pointer.x * -10}px, ${pointer.y * -8 - heroParallax}px, 0)`
                : 'none',
            }}
          >
            <div className="nx-eyebrow">
              <span className="nx-live-dot" />
              {isLive ? 'LIVE MONITORING · SYNTHETIC EVENTS' : 'MONITORING WORKSPACE · READY'}
            </div>
            <h1>
              Risk rarely
              <br />
              arrives <em>alone.</em>
            </h1>
            <p>
              Isolated signals tell part of the story. NEXUS connects equipment, activity and
              environmental evidence to reveal compound risk — with clarity you can act on.
            </p>
            <div className="nx-hero-actions">
              <button type="button" className="nx-button nx-button-primary" onClick={onEnter}>
                Enter platform <span>↗</span>
              </button>
              <button type="button" className="nx-button nx-button-ghost" onClick={onDemo}>
                <i className="nx-play" />
                Explore guided demo
              </button>
            </div>
            <div className="nx-proof">
              <span>
                <i /> Explainable detection
              </span>
              <span>
                <i /> Evidence-led decisions
              </span>
              <span>
                <i /> Supervisor in control
              </span>
            </div>
          </div>

          <div className="nx-hero-stage">
            <div
              className="nx-hero-stage-inner"
              style={{
                transform: motion
                  ? `rotateX(${pointer.y * -5}deg) rotateY(${pointer.x * 7}deg) translateY(${-heroParallax * 0.5}px)`
                  : 'none',
              }}
            >
              <NexusScene
                activeCategories={activeCategories}
                categoryCounts={categoryCounts}
                riskScore={riskScore}
                selectedCategory={selectedCategory}
                onSelectCategory={(category) =>
                  setSelectedCategory((current) => (current === category ? null : category))
                }
                variant="hero"
                motion={motion}
                className="nx-hero-scene"
              />
              <div className="nx-scene-caption">
                <span>
                  <i /> {selectedMeta ? `${selectedMeta.label} selected` : 'Drag to orbit · scroll to zoom'}
                </span>
                <span>{riskScore}/100 peak risk</span>
              </div>
              <button
                type="button"
                className="nx-orbit-hint"
                onClick={() => setSelectedCategory((current) => (current ? null : 'equipment'))}
              >
                <b>N</b>
                <span>
                  COMPOUND
                  <br />
                  INTELLIGENCE
                </span>
              </button>
            </div>
            <div className="nx-floating-stat nx-stat-left">
              <small>ACTIVE INCIDENTS</small>
              <b>{String(openAlerts.length).padStart(2, '0')}</b>
              <span>{openAlerts.length ? 'Supervisor review' : 'All clear'}</span>
            </div>
            <div className="nx-floating-stat nx-stat-right">
              <small>SIGNAL DIMENSIONS</small>
              <b>{activeCategories.length || 3}</b>
              <span>Equipment · Activity · Environment</span>
            </div>
          </div>
        </section>

        <section className="nx-marquee" aria-hidden="true">
          <div className="nx-marquee-track">
            {[0, 1].map((copy) => (
              <div key={copy} className="nx-marquee-group">
                <span>EQUIPMENT</span>
                <i />
                <span>ACTIVITY</span>
                <i />
                <span>ENVIRONMENT</span>
                <i />
                <span>CO-OCCURRENCE</span>
                <i />
                <span>EXPLAINABLE RISK</span>
                <i />
              </div>
            ))}
          </div>
        </section>

        <section className="nx-approach" id="approach">
          <Reveal className="nx-approach-head">
            <small>THE NEXUS APPROACH</small>
            <h2>
              From signals
              <br />
              to <em>understanding.</em>
            </h2>
            <p>
              Three operational dimensions, one temporal window, and a supervisor in control.
              NEXUS does not guess — it shows its evidence.
            </p>
          </Reveal>
          <div className="nx-approach-steps">
            {[
              {
                index: '01',
                title: 'Observe',
                body: 'Read incoming telemetry across equipment, activity and environmental dimensions.',
                meta: '3 categories · continuous ingest',
              },
              {
                index: '02',
                title: 'Correlate',
                body: 'Identify same-zone co-occurrence within a configurable correlation window.',
                meta: '5–60 min window · explainable scoring',
              },
              {
                index: '03',
                title: 'Investigate',
                body: 'Bring timestamped evidence forward so a supervisor can make the final call.',
                meta: 'No automatic closure · human in loop',
              },
            ].map((step, index) => (
              <Reveal key={step.index} delay={index * 90}>
                <article className="nx-step">
                  <b>{step.index}</b>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                  <small>{step.meta}</small>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="nx-capabilities" id="capabilities">
          <Reveal className="nx-section-head">
            <div>
              <small>FULL-SPECTRUM EXPERIENCE</small>
              <h2>
                Every craft, <em>one system.</em>
              </h2>
            </div>
            <p>
              UI, UX, animation, interaction design and live data — engineered together so the
              whole experience feels inevitable.
            </p>
          </Reveal>

          <div className="nx-tabs" role="tablist" aria-label="Experience categories">
            {CAPABILITIES.map((capability) => (
              <button
                key={capability.key}
                type="button"
                role="tab"
                aria-selected={activeTab === capability.key}
                className={`nx-tab ${activeTab === capability.key ? 'is-active' : ''}`}
                onClick={() => setActiveTab(capability.key)}
              >
                {capability.label}
              </button>
            ))}
          </div>

          <div className={`nx-modules ${activeTab === 'all' ? 'is-grid' : 'is-single'}`}>
            {visibleModules.map((module) => (
              <article key={module.key} className="nx-module">
                <div className="nx-module-index">
                  <span>{module.index}</span>
                  <small>{module.label}</small>
                </div>
                <div className="nx-module-copy">
                  <h3>{module.title}</h3>
                  <p>{module.body}</p>
                  <div className="nx-module-tags">
                    {module.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="nx-module-visual" aria-hidden="true">
                  <div className={`nx-visual nx-visual-${module.key}`}>
                    <i />
                    <i />
                    <i />
                    <b>
                      {module.key === 'uiux' && 'AA'}
                      {module.key === 'animation' && '60'}
                      {module.key === 'interactions' && '↗'}
                      {module.key === 'cms' && 'DB'}
                    </b>
                  </div>
                </div>
                <footer>
                  <span>{module.stat}</span>
                  <button type="button" onClick={onEnter}>
                    Open workspace ↗
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </section>

        <section className="nx-dimensions" id="categories">
          <Reveal className="nx-section-head">
            <div>
              <small>INTERACTIVE SIGNAL DIMENSIONS</small>
              <h2>
                Explore the <em>three forces.</em>
              </h2>
            </div>
            <p>
              Select a category node in the 3D scene or from the list below to inspect live
              evidence. Every count is derived from the current monitoring state.
            </p>
          </Reveal>
          <div className="nx-dimensions-grid">
            <Reveal className="nx-dimension-stage">
              <NexusScene
                activeCategories={activeCategories}
                categoryCounts={categoryCounts}
                riskScore={riskScore}
                selectedCategory={selectedCategory}
                onSelectCategory={(category) =>
                  setSelectedCategory((current) => (current === category ? null : category))
                }
                variant="compact"
                motion={motion}
                className="nx-dimension-scene"
              />
              <span className="nx-stage-label">LIVE SCENE · DRAG TO ORBIT</span>
            </Reveal>
            <div className="nx-dimension-list">
              {CATEGORY_ORDER.map((category, index) => {
                const meta = CATEGORY_META[category];
                const isActive = activeCategories.includes(category);
                const isSelected = selectedCategory === category;
                return (
                  <Reveal key={category} delay={index * 80}>
                    <button
                      type="button"
                      className={`nx-dimension-card ${isSelected ? 'is-selected' : ''} ${
                        isActive ? 'is-active' : ''
                      }`}
                      onClick={() =>
                        setSelectedCategory((current) => (current === category ? null : category))
                      }
                    >
                      <span className="nx-dimension-dot" style={{ background: meta.color }} />
                      <span className="nx-dimension-copy">
                        <small>{String(index + 1).padStart(2, '0')} · SIGNAL DIMENSION</small>
                        <b>{meta.label}</b>
                        <em>
                          {isActive
                            ? 'Detected in active compound event'
                            : 'Monitored · no active correlation'}
                        </em>
                      </span>
                      <strong>{String(categoryCounts[category] || 0).padStart(2, '0')}</strong>
                    </button>
                  </Reveal>
                );
              })}
              {selectedCategory && (
                <div className="nx-dimension-detail">
                  <small>{selectedMeta?.label.toUpperCase()} EVIDENCE</small>
                  <p>
                    {selectedCount} recent event{selectedCount === 1 ? '' : 's'} in the current
                    snapshot.
                  </p>
                  {selectedEvents.length > 0 ? (
                    <ul>
                      {selectedEvents.map((event) => (
                        <li key={event.event_id}>
                          <i style={{ background: selectedMeta?.color }} />
                          <span>
                            {event.signal_type.replace(/_/g, ' ')} · {event.zone_id}
                          </span>
                          <b>
                            {event.value} {event.unit}
                          </b>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="nx-dimension-empty">
                      Run a simulator scenario to populate evidence.
                    </p>
                  )}
                  <button type="button" onClick={onEnter}>
                    Investigate in platform ↗
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="nx-live" id="live">
          <Reveal className="nx-live-head">
            <div>
              <small>LIVE OPERATIONAL STATE</small>
              <h2>
                A workspace, <em>not a mockup.</em>
              </h2>
            </div>
            <span className="nx-live-status">
              <i /> {isLive ? 'STATE SYNCHRONISED' : 'AWAITING FIRST SCENARIO'}
            </span>
          </Reveal>
          <div className="nx-live-grid">
            <Reveal className="nx-live-panel">
              <div className="nx-live-panel-head">
                <small>MONITORED ZONES</small>
                <span>{zones.length} zones</span>
              </div>
              <div className="nx-zone-list">
                {zones.length === 0 ? (
                  <p className="nx-live-empty">No zones available yet.</p>
                ) : (
                  zones.map((zone) => (
                    <div key={zone.zone_id} className="nx-zone-row">
                      <span className={`nx-zone-level ${zone.level}`} />
                      <span className="nx-zone-name">
                        <b>{zone.zone_id}</b>
                        <small>{zone.name}</small>
                      </span>
                      <span className="nx-zone-bar">
                        <i style={{ width: `${zone.score}%` }} />
                      </span>
                      <strong>{zone.score}</strong>
                    </div>
                  ))
                )}
              </div>
            </Reveal>
            <Reveal className="nx-live-panel" delay={80}>
              <div className="nx-live-panel-head">
                <small>RECENT EVIDENCE</small>
                <span>{events.length} events</span>
              </div>
              <div className="nx-event-list">
                {events.length === 0 ? (
                  <p className="nx-live-empty">
                    No events yet — launch the simulator to bring the facility to life.
                  </p>
                ) : (
                  events.slice(0, 5).map((event) => (
                    <div key={event.event_id} className="nx-event-row">
                      <i style={{ background: CATEGORY_META[event.category]?.color || '#f07843' }} />
                      <span>
                        <b>{event.signal_type.replace(/_/g, ' ')}</b>
                        <small>
                          {event.zone_id} · {event.machine_id}
                        </small>
                      </span>
                      <strong>
                        {event.value} {event.unit}
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </Reveal>
            <Reveal className="nx-live-panel nx-live-panel-cta" delay={160}>
              <small>READY WHEN YOU ARE</small>
              <h3>Open the full monitoring workspace.</h3>
              <p>
                Incidents, spatial facility view, correlation constellation, simulator, analytics
                and executive reports — all connected to the same live state.
              </p>
              <div className="nx-live-actions">
                <button type="button" className="nx-button nx-button-primary" onClick={onEnter}>
                  Enter platform <span>↗</span>
                </button>
                <button type="button" className="nx-button nx-button-ghost" onClick={onDemo}>
                  Take the tour
                </button>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="nx-footer">
        <div className="nx-footer-brand">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          <b>NEXUS</b>
        </div>
        <span>COMPOUND RISK INTELLIGENCE · SIMULATED DATA</span>
        <span>BUILT FOR CLARITY, NOT NOISE.</span>
      </footer>
    </div>
  );
}
