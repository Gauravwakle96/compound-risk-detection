import { useMemo, useState } from 'react';
import ConfidenceMeter from '../components/ConfidenceMeter.jsx';
import IncidentDetail from '../components/IncidentDetail.jsx';
import RiskBadge from '../components/RiskBadge.jsx';
import StatusChip from '../components/StatusChip.jsx';
import { formatUtcClock } from '../utils/format.js';

export default function IncidentsView({
  state,
  loading,
  windowMinutes = 30,
  selectedAlertId,
  onNavigate,
  onRefreshState,
}) {
  const [filter, setFilter] = useState('all');
  const alerts = state?.alerts || [];

  const filteredAlerts = useMemo(() => {
    if (filter === 'open') return alerts.filter((a) => a.status !== 'closed');
    if (filter === 'closed') return alerts.filter((a) => a.status === 'closed');
    return alerts;
  }, [alerts, filter]);

  if (loading && !state) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4" aria-busy="true">
        <div className="h-80 rounded-lg border border-border bg-surface animate-pulse" />
        <div className="h-96 rounded-lg border border-border bg-surface animate-pulse" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4 items-start">
      <aside className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="p-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text">
            Incidents ({filteredAlerts.length})
          </h2>
          <div className="inline-flex rounded border border-border bg-surface-2 p-0.5 text-xs">
            {['all', 'open', 'closed'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setFilter(opt)}
                className={`px-2 py-0.5 rounded capitalize transition-colors ${
                  filter === opt
                    ? 'bg-accent-bg text-[#2f4f77] font-medium'
                    : 'text-muted hover:text-text'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted space-y-2">
            <p>
              {alerts.length === 0
                ? 'No incidents recorded yet.'
                : `No ${filter} incidents match this filter.`}
            </p>
            {alerts.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/simulator')}
                className="rounded border border-accent/50 bg-accent-bg/60 px-2.5 py-1 text-xs font-medium text-[#2f4f77] hover:bg-accent-bg"
              >
                Run a Simulator Scenario
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-border/80">
            {filteredAlerts.map((alert) => {
              const isSelected = alert.alert_id === selectedAlertId;
              const notCompoundOpen = alert.status !== 'closed' && !alert.compound_active;
              return (
                <li key={alert.alert_id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/incidents/${alert.alert_id}`)}
                    className={`w-full text-left p-3 space-y-2 transition-colors ${
                      isSelected
                        ? 'bg-accent-bg/35 border-l-2 border-l-accent'
                        : 'hover:bg-surface-2/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-accent">
                          {alert.alert_id}
                        </span>
                        <span className="font-mono text-xs text-text">
                          {alert.zone_id}
                        </span>
                      </div>
                      <StatusChip variant={alert.status === 'active' ? 'alert_active' : alert.status} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <RiskBadge level={alert.risk_level} score={alert.risk_score} compact />
                      <ConfidenceMeter score={alert.confidence_score} compact />
                    </div>

                    {notCompoundOpen && (
                      <div className="text-[11px] text-[#8a611a]">
                        No longer compound — awaiting supervisor closure
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-muted">
                      <span className="capitalize">
                        {alert.categories.join(' · ')}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatUtcClock(alert.updated_asof)}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <main>
        {selectedAlertId ? (
          <IncidentDetail
            alertId={selectedAlertId}
            asOf={state?.as_of}
            windowMinutes={windowMinutes}
            refreshKey={`${state?.as_of ?? 'none'}-${windowMinutes}`}
            onStatusChanged={onRefreshState}
          />
        ) : (
          <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">
            {alerts.length > 0
              ? 'Select an incident from the list to inspect evidence, confidence factors, playbook guidance, and lifecycle history.'
              : 'No incidents to display. Compound anomalies across ≥2 categories in a single zone will appear here.'}
          </div>
        )}
      </main>
    </div>
  );
}
