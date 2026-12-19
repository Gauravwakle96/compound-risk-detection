import { formatReadingValue, formatSignalLabel, formatUtcTimeShort } from '../utils/format.js';
import ConfidenceMeter from './ConfidenceMeter.jsx';
import RiskBadge from './RiskBadge.jsx';
import StatusChip from './StatusChip.jsx';

const OUTCOME_STYLES = {
  accepted: {
    label: 'Accepted',
    classes: 'border-[#b9dccd] bg-[#e9f5ef] text-[#235740]',
  },
  late: {
    label: 'Accepted (Late)',
    classes: 'border-[#e4cd9c] bg-[#fbf2df] text-[#8a611a]',
  },
  duplicate: {
    label: 'Duplicate ignored (HTTP 409)',
    classes: 'border-[#c9d6e8] bg-[#edf2f9] text-[#2f4f77]',
  },
  invalid: {
    label: 'Invalid (HTTP 422)',
    classes: 'border-[#e8b5b1] bg-[#fbebea] text-[#a8332c]',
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
        <div className="rounded border border-[#c9d6e8] bg-[#edf2f9] px-2.5 py-1.5 text-xs text-[#2f4f77]">
          {result.error.message}
        </div>
      )}

      {presenterHint && (
        <div className="rounded border border-border bg-surface-2/80 px-2.5 py-1.5 text-[11px] text-text">
          <span className="font-semibold uppercase tracking-wider text-accent mr-1.5">
            Presenter hint:
          </span>
          {presenterHint}
        </div>
      )}

      {evt && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text">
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
            className="rounded border border-current/40 bg-[#faf5ec] px-2.5 py-1 font-semibold text-risk-high-text hover:bg-[#f5eee2]"
          >
            Inspect incident
          </button>
        </div>
      )}

      {ac.type === 'updated' && (
        <div className="rounded-md border border-[#e4cd9c] bg-[#fbf2df] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[#7d5716]">
            <strong>Incident updated:</strong>{' '}
            <span className="font-mono">{ac.alert_id}</span> · Risk{' '}
            <span className="font-mono tabular-nums font-semibold">
              {ac.risk_old} → {ac.risk_new}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/incidents/${ac.alert_id}`)}
            className="rounded border border-[#e4cd9c] bg-[#faf5ec] px-2.5 py-1 font-semibold text-[#7d5716] hover:bg-[#f5eee2]"
          >
            Inspect incident
          </button>
        </div>
      )}

      {ac.type === 'none' && (
        <div className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs text-muted">
          Alert impact: <span className="text-text">No alert created or updated</span>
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
