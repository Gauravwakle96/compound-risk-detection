import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchState, updateConfig } from './api/client.js';
import AppHeader from './components/AppHeader.jsx';
import { useRoute } from './hooks/useRoute.js';
import { formatApiError } from './utils/format.js';
import IncidentsView from './views/IncidentsView.jsx';
import OverviewView from './views/OverviewView.jsx';
import SimulatorView from './views/SimulatorView.jsx';
import RiskIntelligenceView from './views/RiskIntelligenceView.jsx';
import FacilityView from './views/FacilityView.jsx';
import AnalyticsView from './views/AnalyticsView.jsx';
import ReportsView from './views/ReportsView.jsx';
import LandingView from './views/LandingView.jsx';
import GuidedDemoView from './views/GuidedDemoView.jsx';

const POLL_INTERVAL_MS = 2000;

export default function App({ initialPath, initialState = null }) {
  const { route, navigate } = useRoute(initialPath);
  const [entered, setEntered] = useState(Boolean(initialPath));
  const goTo = useCallback((path) => { setEntered(true); navigate(path); }, [navigate]);
  const [state, setState] = useState(initialState);
  const [loading, setLoading] = useState(initialState === null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [windowUpdating, setWindowUpdating] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const audioContextRef = useRef(null);
  const previousOpenCount = useRef(null);

  const loadState = useCallback(async () => {
    try {
      const next = await fetchState();
      setState(next);
      setErrorMessage(null);
      setLoading(false);
    } catch (err) {
      setErrorMessage(formatApiError(err, 'Unable to refresh monitoring state.'));
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
    const id = setInterval(loadState, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [loadState]);

  const handleWindowChange = useCallback(
    async (minutes) => {
      setWindowUpdating(true);
      setErrorMessage(null);
      try {
        await updateConfig(minutes);
        await loadState();
      } catch (err) {
        setErrorMessage(formatApiError(err, 'Failed to update correlation window.'));
      } finally {
        setWindowUpdating(false);
      }
    },
    [loadState]
  );

  const openAlertCount = (state?.alerts || []).filter((a) => a.status !== 'closed').length;
  const windowMinutes = state?.config?.window_minutes ?? 30;
  const handleSoundToggle = useCallback(() => {
    if (!soundEnabled && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !audioContextRef.current) audioContextRef.current = new AudioCtx();
      audioContextRef.current?.resume?.();
    }
    setSoundEnabled((current) => !current);
  }, [soundEnabled]);
  useEffect(() => {
    if (previousOpenCount.current !== null && soundEnabled && openAlertCount > previousOpenCount.current) {
      const ctx = audioContextRef.current;
      if (ctx) {
        const now = ctx.currentTime;
        [660, 880].forEach((frequency, index) => {
          const oscillator = ctx.createOscillator();
          const gain = ctx.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.value = frequency;
          gain.gain.setValueAtTime(0.0001, now + index * 0.13);
          gain.gain.exponentialRampToValueAtTime(0.035, now + index * 0.13 + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.13 + 0.18);
          oscillator.connect(gain);
          gain.connect(ctx.destination);
          oscillator.start(now + index * 0.13);
          oscillator.stop(now + index * 0.13 + 0.2);
        });
      }
    }
    previousOpenCount.current = openAlertCount;
  }, [openAlertCount, soundEnabled]);
  useEffect(() => () => { audioContextRef.current?.close?.(); }, []);

  if (!entered && route.view === 'overview') {
    return (
      <LandingView
        state={state}
        onEnter={() => setEntered(true)}
        onDemo={() => {
          setEntered(true);
          goTo('/demo');
        }}
      />
    );
  }

  return (
    <div className="nexus-app">
      <AppHeader
        asOf={state?.as_of ?? null}
        windowMinutes={windowMinutes}
        onWindowChange={handleWindowChange}
        soundEnabled={soundEnabled}
        onSoundChange={handleSoundToggle}
        windowUpdating={windowUpdating}
        openAlertCount={openAlertCount}
        activeView={route.view}
        onNavigate={goTo}
        errorMessage={errorMessage}
        onDismissError={() => setErrorMessage(null)}
      />

      <main className="nexus-main">
        {route.view === 'overview' && (
          <OverviewView state={state} loading={loading} onNavigate={goTo} />
        )}
        {route.view === 'incidents' && (
          <div className="screen-page incident-shell">
            <section className="screen-hero"><div><small>SUPERVISOR WORKSPACE / INCIDENTS</small><h1>Investigate with <em>evidence.</em></h1><p>Review compound events, inspect the supporting signals and manage the incident lifecycle.</p></div><div className="hero-aside"><span>OPEN INCIDENTS</span><b>{openAlertCount.toString().padStart(2,'0')}</b><small>Supervisor-managed</small></div></section>
            <IncidentsView
              state={state}
              loading={loading}
              windowMinutes={windowMinutes}
              selectedAlertId={route.alertId}
              onNavigate={goTo}
              onRefreshState={loadState}
            />
          </div>
        )}
        {route.view === 'risk-intelligence' && <RiskIntelligenceView state={state} onNavigate={goTo} />}
        {route.view === 'facility' && <FacilityView state={state} onNavigate={goTo} />}
        {route.view === 'analytics' && <AnalyticsView state={state} onNavigate={goTo} />}
        {route.view === 'reports' && <ReportsView state={state} onNavigate={goTo} />}
        {route.view === 'demo' && <GuidedDemoView onNavigate={goTo} />}
        {route.view === 'simulator' && (
          <div className="simulator-shell">
            <section className="screen-hero simulator-intro"><div><small>EXPERIMENT / SCENARIO STUDIO</small><h1>Make the pattern <em>visible.</em></h1><p>Choose a scenario, watch signals unfold and inspect the engine's actual outcome.</p></div><div className="hero-aside"><span>PLAYBACK</span><b>Live sequence</b><small>Start · step · pause · replay</small></div></section>
          <SimulatorView
            asOf={state?.as_of ?? null}
            ingest={state?.ingest ?? null}
            onRefreshState={loadState}
            onNavigate={goTo}
          />
          </div>
        )}
      </main>
    </div>
  );
}
