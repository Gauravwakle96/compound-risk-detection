import { CATEGORIES } from '../../../shared/catalog.js';
import {
  formatAgeFromAsOf,
  formatCategoryLabel,
  formatDurationSeconds,
  formatReadingValue,
  formatSignalLabel,
} from '../utils/format.js';
import ConfidenceMeter from './ConfidenceMeter.jsx';
import { AlertTriangleIcon, EyeIcon, LayersIcon, ShieldCheckIcon } from './Icons.jsx';
import RiskBadge from './RiskBadge.jsx';
import StatusChip from './StatusChip.jsx';

export default function ZoneCard({ zone, asOf, openAlert, onNavigate }) {
  const conditions = zone.conditions || [];
  const watchReadings = zone.watch || [];
  const isCompound = Boolean(zone.compound_active);
  const hasIsolated = !isCompound && conditions.length > 0;

  return (
    <section
      aria-label={`${zone.zone_id} ${zone.name}`}
      className="rounded-lg border border-border bg-surface flex flex-col justify-between overflow-hidden"
    >
      <div className="p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-accent tracking-wider">
                {zone.zone_id}
              </span>
              {openAlert && (
                <button
                  type="button"
                  onClick={() => onNavigate(`/incidents/${openAlert.alert_id}`)}
                  className="text-xs font-mono text-sky-300 hover:text-sky-100 underline underline-offset-2"
                >
                  {openAlert.alert_id}
                </button>
              )}
            </div>
            <h2 className="text-base font-semibold text-text mt-0.5">{zone.name}</h2>
          </div>

          <RiskBadge level={zone.risk_level} score={zone.risk_score} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <ConfidenceMeter score={zone.confidence_score} />
          {isCompound ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-rose-500/60 bg-rose-950/60 px-2 py-0.5 text-xs font-medium text-rose-200">
              <LayersIcon className="w-3.5 h-3.5 shrink-0" />
              Compound active
            </span>
          ) : hasIsolated ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-sky-500/50 bg-sky-950/60 px-2 py-0.5 text-xs font-medium text-sky-200">
              <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0" />
              Isolated (single category)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-2 px-2 py-0.5 text-xs text-muted">
              <ShieldCheckIcon className="w-3.5 h-3.5 shrink-0" />
              No active anomalies
            </span>
          )}
        </div>

        {hasIsolated && (
          <div className="rounded-md border border-sky-500/40 bg-sky-950/30 px-3 py-2 text-xs text-sky-100">
            Single-category anomaly detected — <strong className="font-semibold">not compound</strong> (no cross-category correlation bonus).
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Feed Health
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {CATEGORIES.map((category) => {
              const feed = zone.feeds?.[category] || {
                status: 'missing',
                reasons: ['missing'],
                age_s: null,
                last_event_at: null,
              };
              const ageText =
                feed.age_s !== null && feed.age_s !== undefined
                  ? `${formatDurationSeconds(feed.age_s)} ago`
                  : 'No event';

              return (
                <div
                  key={category}
                  className="flex items-center justify-between gap-2 rounded border border-border bg-surface-2/80 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-slate-200">
                      {formatCategoryLabel(category)}
                    </span>
                    {feed.reasons &&
                      feed.reasons.length > 0 &&
                      feed.status !== 'ok' &&
                      !(
                        feed.status === 'missing' &&
                        feed.reasons.length === 1 &&
                        feed.reasons[0] === 'missing'
                      ) && (
                        <span className="text-[11px] text-muted truncate">
                          ({feed.reasons.join(' + ')})
                        </span>
                      )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums text-[11px] text-muted">
                      {ageText}
                    </span>
                    <StatusChip variant={feed.status} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Active Conditions ({conditions.length})
            </span>
          </div>
          {conditions.length === 0 ? (
            <p className="text-xs text-muted rounded border border-border/60 bg-surface-2/40 px-2.5 py-2">
              No active anomalous conditions in window.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {conditions.map((cond) => (
                <li
                  key={cond.event_id}
                  className="rounded border border-border-strong bg-surface-2 px-2.5 py-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-text">
                      {formatSignalLabel(cond.signal_type)}
                      <span className="ml-1.5 text-[11px] font-mono text-muted">
                        {cond.machine_id}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-amber-200">
                      +{cond.contribution} pts
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span>
                      {formatCategoryLabel(cond.category)} ·{' '}
                      <span className="font-mono tabular-nums text-slate-200">
                        {formatReadingValue(cond.value, cond.unit)}
                      </span>
                      {cond.z_score !== null && cond.z_score !== undefined && (
                        <span className="ml-1.5 font-mono tabular-nums">
                          (z={cond.z_score})
                        </span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatAgeFromAsOf(cond.timestamp, asOf)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <EyeIcon className="w-3.5 h-3.5 text-amber-300" />
              Watch Readings ({watchReadings.length})
            </span>
            <span className="text-[11px] text-muted">Display only · unscored</span>
          </div>
          {watchReadings.length === 0 ? (
            <p className="text-xs text-muted rounded border border-border/60 bg-surface-2/40 px-2.5 py-2">
              No watch readings.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {watchReadings.map((w) => (
                <li
                  key={w.event_id}
                  className="rounded border border-amber-500/40 bg-amber-950/20 px-2.5 py-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-amber-100">
                      {formatSignalLabel(w.signal_type)}
                      <span className="ml-1.5 font-mono text-[11px] text-amber-200/70">
                        {w.machine_id}
                      </span>
                    </span>
                    <StatusChip variant="watch" labelOverride="Watch (unscored)" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span>
                      Value:{' '}
                      <span className="font-mono tabular-nums text-slate-200">
                        {formatReadingValue(w.value, w.unit)}
                      </span>
                      <span className="ml-1.5 font-mono tabular-nums">
                        (range {w.baseline_min}–{w.baseline_max}
                        {w.z_score !== null && w.z_score !== undefined ? `, z=${w.z_score}` : ''})
                      </span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatAgeFromAsOf(w.timestamp, asOf)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {openAlert && (
        <div className="border-t border-border bg-surface-2/90 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">
            {openAlert.compound_active
              ? 'Open compound incident'
              : 'No longer compound — awaiting closure'}
          </span>
          <button
            type="button"
            onClick={() => onNavigate(`/incidents/${openAlert.alert_id}`)}
            className="rounded border border-accent/50 bg-accent-bg/60 px-2.5 py-1 font-medium text-sky-100 hover:bg-accent-bg"
          >
            Inspect incident
          </button>
        </div>
      )}
    </section>
  );
}
