import { formatReadingValue, formatSignalLabel, formatUtcTimeShort } from '../utils/format.js';
import ConfidenceMeter from './ConfidenceMeter.jsx';
import RiskBadge from './RiskBadge.jsx';
import StatusChip from './StatusChip.jsx';

const OUTCOME_STYLES = {
  accepted: {
    label: 'Accepted',
    classes: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200',
  },
  late: {
    label: 'Accepted (Late)',
    classes: 'border-amber-500/60 bg-amber-950/60 text-amber-200',
  },
  duplicate: {
    label: 'Duplicate ignored (HTTP 409)',
    classes: 'border-sky-500/60 bg-sky-950/60 text-sky-200',
  },
  invalid: {
    label: 'Invalid (HTTP 422)',
    classes: 'border-rose-500/60 bg-rose-950/60 text-rose-200',
  },
};

export default function StepOutcomeCard({
  result,
  presenterHint = null,
  isLatest = false,
  onNavigate,
}) {
  const outcomeCfg = OUTCOME_STYLES[result.outcome] || OUTCOME_STYLES.accepted;
  const ac = result.alerts_changed || { type: 'none' };
  const zs = result.zone_state;
  const evt = result.event;

  return (
    <article
      className={`rounded-lg border p-3 space-y-2 ${
        isLatest
          ? 'border-accent/60 bg-surface'
          : 'border-border bg-surface/80'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-text">
            Step #{result.step_index}
          </span>
          <span
            className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${outcomeCfg.classes}`}
          >
            {outcomeCfg.label}
          </span>
        </div>

        {evt && (
          <span className="font-mono text-[11px] text-muted">
            {evt.event_id} · {formatUtcTimeShort(evt.timestamp)}
          </span>
        )}
      </div>

      {result.error?.message && (
        <div className="rounded border border-sky-500/40 bg-sky-950/30 px-2.5 py-1.5 text-xs text-sky-100">
          {result.error.message}
        </div>
      )}

      {presenterHint && (
        <div className="rounded border border-border bg-surface-2/80 px-2.5 py-1.5 text-[11px] text-slate-200">
          <span className="font-semibold uppercase tracking-wider text-accent mr-1.5">
            Presenter hint:
          </span>
          {presenterHint}
        </div>
      )}

      {evt && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
          <span>
            <span className="font-mono text-accent">{evt.zone_id}</span> ·{' '}
            <span className="font-mono">{evt.machine_id}</span>
          </span>
          <span>
            {formatSignalLabel(evt.signal_type)}:{' '}
            <strong className="font-mono tabular-nums">
              {formatReadingValue(evt.value, evt.unit)}
            </strong>
          </span>
          <StatusChip variant={evt.reading_state} />
          {evt.z_score !== null && evt.z_score !== undefined && (
            <span className="font-mono tabular-nums text-muted">
              z={evt.z_score}
            </span>
          )}
        </div>
      )}

      {ac.type === 'created' && (
        <div className="rounded-md border border-risk-high-border bg-risk-high-bg/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-risk-high-text">
            <strong>Incident created:</strong>{' '}
            <span className="font-mono">{ac.alert_id}</span> (Risk{' '}
            <span className="font-mono tabular-nums font-semibold">
              {ac.risk_score}
            </span>{' '}
            · {ac.risk_level})
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/incidents/${ac.alert_id}`)}
            className="rounded border border-current/40 bg-black/25 px-2.5 py-1 font-semibold text-risk-high-text hover:bg-black/40"
          >
            Inspect incident
          </button>
        </div>
      )}

      {ac.type === 'updated' && (
        <div className="rounded-md border border-amber-500/60 bg-amber-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-amber-100">
            <strong>Incident updated:</strong>{' '}
            <span className="font-mono">{ac.alert_id}</span> · Risk{' '}
            <span className="font-mono tabular-nums font-semibold">
              {ac.risk_old} → {ac.risk_new}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/incidents/${ac.alert_id}`)}
            className="rounded border border-amber-400/50 bg-black/25 px-2.5 py-1 font-semibold text-amber-100 hover:bg-black/40"
          >
            Inspect incident
          </button>
        </div>
      )}

      {ac.type === 'none' && (
        <div className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs text-muted">
          Alert impact: <span className="text-slate-200">No alert created or updated</span>
        </div>
      )}

      {zs && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-muted">{zs.zone_id} state:</span>
            <RiskBadge level={zs.risk_level} score={zs.risk_score} compact />
            <ConfidenceMeter score={zs.confidence_score} compact />
          </div>
          <div className="text-[11px] text-muted font-mono tabular-nums">
            {zs.compound_active ? 'compound: yes' : 'compound: no'} · conditions:{' '}
            {zs.conditions?.length || 0} · watch: {zs.watch?.length || 0}
          </div>
        </div>
      )}
    </article>
  );
}
