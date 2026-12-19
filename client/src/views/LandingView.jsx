import { useEffect, useMemo, useRef, useState } from 'react';
import NexusScene from '../components/three/NexusScene.jsx';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  getActiveCategories,
  getCategoryCounts,
  getZoneRisk,
} from '../components/three/threeData.js';

const CATEGORY_WEIGHTS = { equipment: 30, activity: 25, environmental: 30 };
const COMPOUND_BONUS = 15;
const SAMPLE_EVENTS = {
  equipment: {
    signal: 'vibration',
    value: 9.2,
    unit: 'mm/s',
    label: 'MCH_A02 · bearing vibration',
    baseline: 'baseline 2–5 mm/s',
  },
  activity: {
    signal: 'worker_count',
    value: 24,
    unit: 'persons',
    label: 'ZONE_A · refit crew density',
    baseline: 'baseline 4–20 persons',
  },
  environmental: {
    signal: 'ambient_temperature',
    value: 41.5,
    unit: '°C',
    label: 'ZONE_A · ambient temperature',
    baseline: 'baseline 24–34 °C',
  },
};
const ZERO_SEVERITY = { equipment: 0, activity: 0, environmental: 0 };
const DEMO_SEVERITY = { equipment: 0.96, activity: 0.9, environmental: 0.88 };
const LAB_CLOCK = ['09:04:12', '09:04:52', '09:05:58'];
const NAV_SECTIONS = [
  { id: 'approach', label: 'Approach' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'categories', label: 'Dimensions' },
  { id: 'lab', label: 'Correlation Lab' },
  { id: 'live', label: 'Live state' },
];
const MARQUEE_ITEMS = [
  'EQUIPMENT',
  'ACTIVITY',
  'ENVIRONMENT',
  'CO-OCCURRENCE',
  'EXPLAINABLE RISK',
  'SUPERVISOR IN CONTROL',
];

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
  const [booted, setBooted] = useState(false);
  const [activeNav, setActiveNav] = useState('approach');
  const [labSeverity, setLabSeverity] = useState(ZERO_SEVERITY);
  const [labStep, setLabStep] = useState(-1);
  const [labPlaying, setLabPlaying] = useState(false);
  const [labCase, setLabCase] = useState('sample');
  const [spot, setSpot] = useState({ x: 50, y: 50 });
  const audioRef = useRef(null);

  const labScore = useMemo(() => {
    const parts = CATEGORY_ORDER.reduce(
      (sum, category) => sum + (labSeverity[category] || 0) * CATEGORY_WEIGHTS[category],
      0
    );
    const activeCount = CATEGORY_ORDER.filter((category) => (labSeverity[category] || 0) > 0).length;
    const bonus = activeCount >= 2 ? COMPOUND_BONUS : 0;
    return {
      parts,
      bonus,
      total: Math.max(0, Math.min(100, Math.round(parts + bonus))),
      activeCount,
    };
  }, [labSeverity]);

  const labLevel =
    labScore.total >= 75 ? 'critical' : labScore.total >= 60 ? 'high' : labScore.total >= 40 ? 'medium' : 'low';

  const labVerdict =
    labScore.activeCount >= 2
      ? { kind: 'compound', title: 'Compound risk detected', body: 'Two or more dimensions co-occur in one zone inside the correlation window.' }
      : labScore.activeCount === 1
        ? { kind: 'isolated', title: 'Isolated signal — not compound', body: 'One dimension alone does not meet the compound threshold. Keep monitoring.' }
        : { kind: 'clear', title: 'All quiet', body: 'No dimensions firing. This is the baseline state of a healthy facility.' };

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
    const timer = setTimeout(() => setBooted(true), 1150);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!labPlaying) return undefined;
    const order = ['equipment', 'activity', 'environmental'];
    const timer = setInterval(() => {
      setLabStep((current) => {
        const next = current + 1;
        if (next >= order.length) {
          setLabPlaying(false);
          return current;
        }
        const category = order[next];
        setLabSeverity((previous) => ({ ...previous, [category]: DEMO_SEVERITY[category] }));
        return next;
      });
    }, 320);
    return () => clearInterval(timer);
  }, [labPlaying]);

  useEffect(() => {
    if (!motion) return undefined;
    const sections = NAV_SECTIONS.map((item) => document.getElementById(item.id)).filter(Boolean);
    if (sections.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActiveNav(visible.target.id);
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: [0.05, 0.25, 0.5] }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [motion]);

  useEffect(() => {
    if (!motion || typeof window === 'undefined') return undefined;
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches === false) return undefined;
    document.documentElement.classList.add('nx-cursor-on');
    const dot = document.getElementById('nx-cursor');
    const move = (event) => {
      if (dot) dot.style.transform = 'translate3d(' + event.clientX + 'px,' + event.clientY + 'px,0)';
    };
    const grow = (event) => {
      if (event.target?.closest?.('button, a, [data-cursor]')) dot?.classList.add('is-grow');
    };
    const shrink = (event) => {
      if (event.target?.closest?.('button, a, [data-cursor]')) dot?.classList.remove('is-grow');
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerover', grow);
    document.addEventListener('pointerout', shrink);
    return () => {
      document.documentElement.classList.remove('nx-cursor-on');
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerover', grow);
      document.removeEventListener('pointerout', shrink);
    };
  }, [motion]);

  const toggleLabCategory = (category) => {
    setLabCase('manual');
    setLabPlaying(false);
    setLabStep(-1);
    setLabSeverity((previous) => ({
      ...previous,
      [category]: (previous[category] || 0) > 0 ? 0 : DEMO_SEVERITY[category],
    }));
  };

  const runLabScenario = (kind) => {
    setLabPlaying(false);
    setLabStep(-1);
    if (kind === 'compound') {
      setLabSeverity({ ...DEMO_SEVERITY });
      setLabCase('compound');
      return;
    }
    if (kind === 'isolated') {
      setLabSeverity({ equipment: DEMO_SEVERITY.equipment, activity: 0, environmental: 0 });
      setLabCase('isolated');
      return;
    }
    setLabSeverity(ZERO_SEVERITY);
    setLabCase('clear');
  };

  const playLab = () => {
    setLabSeverity(ZERO_SEVERITY);
    setLabStep(-1);
    setLabCase('compound');
    setLabPlaying((value) => !value);
  };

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

  const handleSpotlight = (event) => {
    const card = event.target?.closest?.('.nx-spot, .nx-module');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', ((event.clientX - rect.left) / rect.width) * 100 + '%');
    card.style.setProperty('--my', ((event.clientY - rect.top) / rect.height) * 100 + '%');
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
    <div
      className={`landing nx-landing ${motion ? 'motion-on' : ''} ${booted ? 'is-booted' : ''}`}
      onPointerMove={handleSpotlight}
    >
      {!booted && (
        <div className="nx-preloader" aria-hidden="true">
          <div className="nx-preloader-inner">
            <span className="nx-preloader-mono">NEXUS / COMPOUND RISK INTELLIGENCE</span>
            <span className="nx-preloader-word">NEXUS</span>
            <span className="nx-preloader-bar"><i /></span>
          </div>
        </div>
      )}
      <div className="landing-grain" />
      <div className="nx-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="nx-scroll-progress" aria-hidden="true">
        <i style={{ transform: `scaleX(${Math.min(1, scrollY / 2400)})` }} />
      </div>
      <div className="nx-cursor" id="nx-cursor" aria-hidden="true" />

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
          {NAV_SECTIONS.map((item) => (
            <a key={item.id} href={`#${item.id}`} className={activeNav === item.id ? 'is-active' : ''}>
              {item.label}
            </a>
          ))}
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
          <span className="nx-hero-ghost" aria-hidden="true">N</span>
          <span className="nx-hero-side-label" aria-hidden="true">SIGNAL INTELLIGENCE — 2026</span>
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
              <span className="nx-hero-line">Risk rarely</span>
              <span className="nx-hero-line">arrives <em>alone.</em></span>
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
                mode={labScore.activeCount >= 2 ? 'converge' : 'orbit'}
                className="nx-hero-scene"
              />
              <div className="nx-scene-caption">
                <span>
                  <i /> {selectedMeta ? `${selectedMeta.label} selected` : labScore.activeCount >= 2 ? 'FIELD CONVERGING · THREE DIMENSIONS ACTIVE' : 'Drag to orbit · scroll to zoom'}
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
                {MARQUEE_ITEMS.map((item) => (
                  <span key={`${copy}-${item}`} className="nx-marquee-item">
                    {item} <i />
                  </span>
                ))}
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
          <div className="nx-approach-steps nx-spot-grid">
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
                <article className="nx-step nx-spot">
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
        <section className="nx-lab" id="lab" data-cursor="true">
          <Reveal className="nx-section-head">
            <div>
              <small>INTERACTIVE CORRELATION LAB</small>
              <h2>
                Three signals. <em>One verdict.</em>
              </h2>
            </div>
            <p>
              Toggle the three dimensions and watch the risk engine — weights 30 / 25 / 30, plus a
              15-point compound bonus at two or more dimensions — decide in real time.
            </p>
          </Reveal>
          <div className="nx-lab-grid">
            <Reveal className="nx-lab-stage">
              <div className="nx-lab-stage-head">
                <span>SCENARIO / {labCase.toUpperCase()}</span>
                <button type="button" className="nx-lab-play" onClick={playLab} aria-pressed={labPlaying}>
                  <i className={labPlaying ? 'is-pause' : 'is-play'} />
                  {labPlaying ? 'Pause sequence' : 'Play sequence'}
                </button>
              </div>
              <div className="nx-lab-dial" data-level={labLevel}>
                <svg viewBox="0 0 240 240" role="img" aria-label={`Risk gauge ${labScore.total} of 100`}>
                  <circle cx="120" cy="120" r="104" className="nx-lab-dial-track" />
                  <circle
                    cx="120"
                    cy="120"
                    r="104"
                    className="nx-lab-dial-value"
                    pathLength="100"
                    style={{ strokeDasharray: `${labScore.total} 100` }}
                  />
                  <circle cx="120" cy="120" r="84" className="nx-lab-dial-inner" />
                </svg>
                <div className="nx-lab-dial-readout">
                  <small>RISK SCORE</small>
                  <b>{String(labScore.total).padStart(2, '0')}</b>
                  <span>{labLevel.toUpperCase()} / 100</span>
                </div>
              </div>
              <div className="nx-lab-verdict" data-kind={labVerdict.kind}>
                <i />
                <div>
                  <b>{labVerdict.title}</b>
                  <span>{labVerdict.body}</span>
                </div>
              </div>
              <div className="nx-lab-scenarios">
                <button type="button" className={labCase === 'compound' ? 'is-active' : ''} onClick={() => runLabScenario('compound')}>
                  All three firing
                </button>
                <button type="button" className={labCase === 'isolated' ? 'is-active' : ''} onClick={() => runLabScenario('isolated')}>
                  Isolated only
                </button>
                <button type="button" className={labCase === 'clear' ? 'is-active' : ''} onClick={() => runLabScenario('clear')}>
                  Reset to quiet
                </button>
              </div>
            </Reveal>
            <div className="nx-lab-controls">
              {CATEGORY_ORDER.map((category, index) => {
                const meta = CATEGORY_META[category];
                const isOn = (labSeverity[category] || 0) > 0;
                const sample = SAMPLE_EVENTS[category];
                return (
                  <Reveal key={category} delay={index * 70}>
                    <button
                      type="button"
                      className={`nx-lab-toggle ${isOn ? 'is-on' : ''}`}
                      style={{ '--cat-color': meta.color }}
                      onClick={() => toggleLabCategory(category)}
                      aria-pressed={isOn}
                    >
                      <span className="nx-lab-toggle-head">
                        <i />
                        <span>
                          <small>WEIGHT {CATEGORY_WEIGHTS[category]} · {meta.label.toUpperCase()}</small>
                          <b>{isOn ? sample.label : 'No signal in window'}</b>
                        </span>
                        <em>{isOn ? '+' + Math.round(labSeverity[category] * CATEGORY_WEIGHTS[category]) : '0'}</em>
                      </span>
                      <span className="nx-lab-toggle-body">
                        <span>
                          {isOn ? `${sample.value} ${sample.unit}` : '—'} · {sample.baseline}
                        </span>
                        <strong>{isOn ? 'FIRING' : 'QUIET'}</strong>
                      </span>
                      <span className="nx-lab-meter"><i style={{ width: `${isOn ? Math.round(labSeverity[category] * 100) : 0}%` }} /></span>
                    </button>
                  </Reveal>
                );
              })}
              <Reveal className="nx-lab-formula" delay={220}>
                <span>
                  {labScore.parts.toFixed(0)} <small>weighted</small>
                </span>
                <b>+</b>
                <span className={labScore.bonus ? 'is-hot' : ''}>
                  {labScore.bonus} <small>compound bonus</small>
                </span>
                <b>=</b>
                <span className="is-total">
                  {labScore.total} <small>of 100</small>
                </span>
              </Reveal>
            </div>
          </div>
        </section>
      </main>

      <footer className="nx-footer" data-cursor="true">
        <div className="nx-footer-cta">
          <small>READY TO SEE EVERYTHING IN ONE PLACE?</small>
          <h2>
            Stop reacting. <em>Start seeing.</em>
          </h2>
          <div className="nx-footer-actions">
            <button type="button" className="nx-button nx-button-primary" onClick={onEnter}>
              Enter the platform <span>↗</span>
            </button>
            <button type="button" className="nx-button nx-button-ghost" onClick={onDemo}>
              <i className="nx-play" /> Take the 4-chapter tour
            </button>
          </div>
        </div>
        <div className="nx-footer-brand">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          <b>NEXUS</b>
          <span>COMPOUND RISK INTELLIGENCE</span>
        </div>
        <div className="nx-footer-meta">
          <span>SIMULATED DATA · SYNTHETIC EVENTS</span>
          <span>BUILT FOR CLARITY, NOT NOISE.</span>
          <span>© 2026</span>
        </div>
      </footer>
    </div>
  );
}
