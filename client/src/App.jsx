import { useCallback, useEffect, useState } from 'react';
import { fetchState, updateConfig } from './api/client.js';
import AppHeader from './components/AppHeader.jsx';
import { useRoute } from './hooks/useRoute.js';
import { formatApiError } from './utils/format.js';
import IncidentsView from './views/IncidentsView.jsx';
import OverviewView from './views/OverviewView.jsx';
import SimulatorView from './views/SimulatorView.jsx';

const POLL_INTERVAL_MS = 2000;

export default function App({ initialPath, initialState = null }) {
  const { route, navigate } = useRoute(initialPath);
  const [state, setState] = useState(initialState);
  const [loading, setLoading] = useState(initialState === null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [windowUpdating, setWindowUpdating] = useState(false);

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

  return (
    <div className="min-h-screen bg-canvas text-text flex flex-col">
      <AppHeader
        asOf={state?.as_of ?? null}
        windowMinutes={windowMinutes}
        onWindowChange={handleWindowChange}
        windowUpdating={windowUpdating}
        openAlertCount={openAlertCount}
        activeView={route.view}
        onNavigate={navigate}
        errorMessage={errorMessage}
        onDismissError={() => setErrorMessage(null)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5">
        {route.view === 'overview' && (
          <OverviewView state={state} loading={loading} onNavigate={navigate} />
        )}
        {route.view === 'incidents' && (
          <IncidentsView
            state={state}
            loading={loading}
            windowMinutes={windowMinutes}
            selectedAlertId={route.alertId}
            onNavigate={navigate}
            onRefreshState={loadState}
          />
        )}
        {route.view === 'simulator' && (
          <SimulatorView
            asOf={state?.as_of ?? null}
            ingest={state?.ingest ?? null}
            onRefreshState={loadState}
            onNavigate={navigate}
          />
        )}
      </main>
    </div>
  );
}
