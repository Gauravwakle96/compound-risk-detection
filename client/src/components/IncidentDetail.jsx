import { useEffect, useState } from 'react';
import { fetchAlertDetail, updateAlertStatus } from '../api/client.js';
import {
  formatAgeFromAsOf,
  formatApiError,
  formatReadingValue,
  formatSignalLabel,
  formatUtcClock,
} from '../utils/format.js';
import CategoryChip from './CategoryChip.jsx';
import ConfidenceMeter from './ConfidenceMeter.jsx';
import EvidenceTimeline from './EvidenceTimeline.jsx';
import { AlertTriangleIcon, CheckCircleIcon } from './Icons.jsx';
import RiskBadge from './RiskBadge.jsx';
import StatusChip from './StatusChip.jsx';

const ALLOWED_TRANSITIONS = {
  active: [
    { status: 'acknowledged', label: 'Acknowledge' },
    { status: 'investigating', label: 'Start Investigation' },
    { status: 'closed', label: 'Close Incident' },
  ],
  acknowledged: [
    { status: 'investigating', label: 'Start Investigation' },
    { status: 'closed', label: 'Close Incident' },
  ],
  investigating: [{ status: 'closed', label: 'Close Incident' }],
  closed: [],
};

export default function IncidentDetail({
  alertId,
  asOf,
  windowMinutes = 30,
  refreshKey,
  onStatusChanged,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [note, setNote] = useState('');
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    setNote('');
    setNoteExpanded(false);
    setConfirmingClose(false);
    setActionError(null);
  }, [alertId]);

  useEffect(() => {
    if (!alertId) return undefined;
    let cancelled = false;
    setLoading((prev) => (detail?.alert_id === alertId ? prev : true));
    setLoadError(null);

    fetchAlertDetail(alertId)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (err?.status === 404 || err?.code === 'NOT_FOUND') {
            setLoadError('This incident no longer exists (demo data resets on restart).');
          } else {
            setLoadError(formatApiError(err, 'Unable to load incident details.'));
          }
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [alertId, refreshKey]);

  async function handleTransition(nextStatus) {
    if (!detail) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const updated = await updateAlertStatus(detail.alert_id, {
        status: nextStatus,
        note,
      });
      setDetail(updated);
      setNote('');
      setNoteExpanded(false);
      setConfirmingClose(false);
      if (onStatusChanged) onStatusChanged();
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to update incident status.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && (!detail || detail.alert_id !== alertId)) {
    return (
      <div
        className="rounded-lg border border-border bg-surface p-6 space-y-4 animate-pulse"
        aria-busy="true"
        aria-label="Loading incident detail"
      >
        <div className="h-7 w-64 rounded bg-surface-2" />
        <div className="h-24 rounded bg-surface-2" />
        <div className="h-44 rounded bg-surface-2" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-risk-high-border bg-risk-high-bg/30 p-5 text-sm text-risk-high-text flex items-start gap-3"
      >
        <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold">Unable to load incident</div>
          <p className="text-xs mt-1 text-slate-200">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!detail) return null;

  const transitions = ALLOWED_TRANSITIONS[detail.status] || [];
  const isOpenNotCompound = detail.status !== 'closed' && !detail.compound_active;
  const effectiveAsOf = asOf || detail.updated_asof;

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-accent">
                {detail.alert_id}
              </span>
              <span className="font-mono text-xs rounded border border-border bg-surface-2 px-2 py-0.5 text-text">
                {detail.zone_id}
              </span>
              <StatusChip variant={detail.status === 'active' ? 'alert_active' : detail.status} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted font-mono tabular-nums">
              <span>Created: {formatUtcClock(detail.created_asof)}</span>
              <span>Updated: {formatUtcClock(detail.updated_asof)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={detail.risk_level} score={detail.risk_score} />
            <ConfidenceMeter score={detail.confidence_score} />
          </div>
        </div>

        {isOpenNotCompound && (
          <div className="rounded-md border border-amber-500/50 bg-amber-950/40 px-3 py-2 text-xs text-amber-100">
            <strong>No longer compound — awaiting supervisor closure.</strong>{' '}
            Conditions no longer span multiple categories; residual risk reflects remaining active evidence until manually closed.
          </div>
        )}

        <div className="rounded-md border border-border bg-surface-2 p-3 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Assessment Explanation
          </div>
          <p className="text-sm text-text leading-relaxed">
            {detail.explanation?.text || 'No explanation text available.'}
          </p>
          {detail.explanation?.parts?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {detail.explanation.parts.map((part, idx) => (
                <CategoryChip
                  key={`${part.signal_type}-${part.machine_id}-${idx}`}
                  category={part.category}
                  suffix={`· ${formatSignalLabel(part.signal_type)} (${part.machine_id})`}
                />
              ))}
            </div>
          )}
          {detail.explanation?.limits?.length > 0 && (
            <div className="mt-2 rounded border border-amber-500/40 bg-amber-950/30 px-2.5 py-2 text-xs text-amber-200 space-y-1">
              <div className="font-semibold text-[11px] uppercase tracking-wider">
                Data Confidence Limitations
              </div>
              <ul className="list-disc list-inside space-y-0.5">
                {detail.explanation.limits.map((limit, idx) => (
                  <li key={idx}>{limit}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="incident-spatial-context">
          <div className="incident-spatial-mini"><span className="mini-facility-core"/><i/><i/><i/></div>
          <div><small>SPATIAL CONTEXT</small><strong>{detail.zone_id}</strong><span>Zone reference from incident evidence · conceptual facility view</span></div>
          <span className="incident-context-tag">ZONE LINKED</span>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text">Supervisor Lifecycle</h3>
          {detail.status === 'closed' && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted">
              <CheckCircleIcon className="w-3.5 h-3.5" />
              Closed (terminal state)
            </span>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded border border-risk-high-border bg-risk-high-bg/40 px-3 py-2 text-xs text-risk-high-text"
          >
            {actionError}
          </div>
        )}

        {transitions.length > 0 ? (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Supervisor Note (optional)</span>
              {noteExpanded || note ? (
                <textarea
                  rows={3}
                  autoFocus={noteExpanded && !note}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={() => {
                    if (!note.trim()) setNoteExpanded(false);
                  }}
                  disabled={submitting}
                  placeholder="Record inspection findings, field verification, or closure rationale..."
                  className="w-full rounded-md border border-border-strong bg-surface-2 px-3 py-2 text-xs text-text placeholder:text-muted/70 disabled:opacity-60"
                />
              ) : (
                <input
                  type="text"
                  value={note}
                  onFocus={() => setNoteExpanded(true)}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={submitting}
                  placeholder="Add an optional supervisor note..."
                  className="w-full rounded-md border border-border-strong bg-surface-2 px-3 py-1.5 text-xs text-text placeholder:text-muted/70 disabled:opacity-60"
                />
              )}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {transitions.map((t) => {
                if (t.status === 'closed') {
                  return confirmingClose ? (
                    <div
                      key="closed-confirm"
                      className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-500/60 bg-emerald-950/30 px-3 py-1.5 text-xs"
                    >
                      <span className="text-emerald-100 font-medium">
                        Close this incident? This cannot be undone.
                      </span>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleTransition('closed')}
                        className="rounded border border-emerald-400/60 bg-emerald-900/70 px-2.5 py-1 font-semibold text-emerald-50 hover:bg-emerald-800/80 disabled:opacity-50"
                      >
                        {submitting ? 'Closing...' : 'Confirm Close'}
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setConfirmingClose(false)}
                        className="rounded border border-border-strong bg-surface-2 px-2.5 py-1 font-medium text-muted hover:text-text disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      key={t.status}
                      type="button"
                      disabled={submitting}
                      onClick={() => setConfirmingClose(true)}
                      className="rounded-md border border-emerald-500/60 bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-900/70 disabled:opacity-50"
                    >
                      {t.label}
                    </button>
                  );
                }
                return (
                  <button
                    key={t.status}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleTransition(t.status)}
                    className="rounded-md border border-accent/60 bg-accent-bg px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-accent-bg/80 disabled:opacity-50"
                  >
                    {submitting ? 'Updating...' : t.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted">
            This incident is closed. Any subsequent compound condition in {detail.zone_id} will generate a new incident.
          </p>
        )}
      </section>

      <section className="incident-vertical-timeline">
        <div className="incident-timeline-heading"><small>EVENT CHRONOLOGY</small><h3>How the evidence unfolded</h3><p>Timestamped readings associated with this incident.</p></div>
        <div className="incident-timeline-list">
          {(detail.evidence || []).slice().sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp)).map((row,idx)=>(
            <article key={row.event_id} className="incident-timeline-item">
              <span className={`incident-timeline-dot ${row.category}`}/>
              <div><small>{String(idx+1).padStart(2,'0')} · {row.category}</small><strong>{formatSignalLabel(row.signal_type)}</strong><span>{row.machine_id} · {formatReadingValue(row.value,row.unit)} · baseline {row.baseline_min}–{row.baseline_max} {row.unit}</span></div>
              <time>{formatUtcClock(row.timestamp)}</time>
            </article>
          ))}
        </div>
      </section>

      <section className="incident-evidence-cards">
        <div><small>KEY EVIDENCE</small><h3>Readings behind the assessment</h3></div>
        <div className="incident-evidence-grid">
          {(detail.evidence || []).map((row)=>(
            <article key={row.event_id}>
              <span className={`incident-timeline-dot ${row.category}`}/>
              <small>{row.category} · {row.machine_id}</small>
              <strong>{formatSignalLabel(row.signal_type)}</strong>
              <b>{formatReadingValue(row.value,row.unit)}</b>
              <span>Baseline {row.baseline_min}–{row.baseline_max} {row.unit}</span>
              <em>+{row.contribution} pts contribution</em>
            </article>
          ))}
        </div>
      </section>

      <details className="incident-technical-details">
        <summary>Technical correlation timeline and full evidence table <span>{detail.evidence?.length || 0} records</span></summary>
        <EvidenceTimeline
          evidence={detail.evidence || []}
          asOf={effectiveAsOf}
          windowMinutes={windowMinutes}
        />
      <section className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text">
            Evidence ({detail.evidence?.length || 0})
          </h3>
          <span className="text-[11px] text-muted">
            Current vs peak risk contribution
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-2 text-[11px] uppercase tracking-wider text-muted">
                <th className="py-2 px-3 font-semibold">State</th>
                <th className="py-2 px-3 font-semibold">Category / Signal</th>
                <th className="py-2 px-3 font-semibold">Machine</th>
                <th className="py-2 px-3 font-semibold">Reading vs Baseline</th>
                <th className="py-2 px-3 font-semibold">z-score</th>
                <th className="py-2 px-3 font-semibold">Contribution</th>
                <th className="py-2 px-3 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {(detail.evidence || []).map((row) => (
                <tr key={row.event_id} className="hover:bg-surface-2/50">
                  <td className="py-2 px-3 whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusChip variant={row.state} />
                      {row.is_late && <StatusChip variant="late" />}
                    </div>
                  </td>
                  <td className="py-2 px-3 space-y-1">
                    <div className="font-medium text-text">
                      {formatSignalLabel(row.signal_type)}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted">
                      <CategoryChip category={row.category} />
                      <span>quality: {row.data_quality}</span>
                    </div>
                  </td>
                  <td className="py-2 px-3 font-mono text-text whitespace-nowrap">
                    {row.machine_id}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                    <div className="text-text">
                      {formatReadingValue(row.value, row.unit)}
                    </div>
                    <div className="text-[11px] text-muted">
                      base {row.baseline_min}–{row.baseline_max} {row.unit}
                    </div>
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-muted whitespace-nowrap">
                    {row.z_score !== null && row.z_score !== undefined ? row.z_score : '—'}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                    <span className="text-text font-semibold">{row.contribution}</span>
                    <span className="text-muted"> / peak {row.peak_contribution}</span>
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                    <div className="text-text">{formatUtcClock(row.timestamp)}</div>
                    <div className="text-[11px] text-muted">
                      {formatAgeFromAsOf(row.timestamp, effectiveAsOf)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </details>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text">Confidence Factors</h3>
            <ConfidenceMeter score={detail.confidence_score} compact />
          </div>
          <div className="space-y-2">
            {(detail.confidence_factors || []).map((cf) => (
              <div
                key={cf.category}
                className="rounded border border-border bg-surface-2 px-3 py-2 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CategoryChip category={cf.category} />
                    <StatusChip variant={cf.status} />
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-muted">
                    {cf.penalty === 0 ? '0 penalty' : `${cf.penalty} pts`}
                  </span>
                </div>
                <p className="text-[11px] text-muted">{cf.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">Playbook Guidance</h3>
            {detail.recommendations?.label && (
              <span className="rounded border border-amber-500/40 bg-amber-950/30 px-2 py-0.5 text-[11px] text-amber-200">
                {detail.recommendations.label}
              </span>
            )}
          </div>

          {!detail.recommendations ? (
            <p className="text-xs text-muted rounded border border-border bg-surface-2 px-3 py-2.5">
              No active conditions — no playbook recommendations are currently matched.
            </p>
          ) : (
            <div className="space-y-3">
              {detail.recommendations.matched_rules?.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded border border-border bg-surface-2 px-3 py-2 text-xs space-y-1"
                >
                  <div className="font-semibold text-text">{rule.title}</div>
                  <p className="text-muted text-[11px]">{rule.basis}</p>
                </div>
              ))}
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-200">
                {detail.recommendations.steps?.map((step, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
        <h3 className="text-sm font-semibold text-text">Incident History</h3>
        <ol className="space-y-2">
          {(detail.history || []).map((entry, idx) => {
            const prevStatus = entry.previous?.status;
            const newStatus = entry.new?.status;
            const prevRisk = entry.previous?.risk_score;
            const newRisk = entry.new?.risk_score;
            const prevConf = entry.previous?.confidence_score;
            const newConf = entry.new?.confidence_score;

            return (
              <li
                key={`${entry.action}-${entry.at_asof}-${idx}`}
                className="rounded border border-border bg-surface-2 px-3 py-2.5 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-accent">
                      {entry.action}
                    </span>
                    {entry.action === 'status_changed' && (
                      <span className="text-text font-medium">
                        {prevStatus} → {newStatus}
                      </span>
                    )}
                    {entry.action === 'created' && (
                      <span className="text-text font-mono tabular-nums">
                        status {newStatus} · risk {newRisk} · confidence {newConf ?? '—'}%
                      </span>
                    )}
                    {entry.action === 'score_updated' && (
                      <span className="text-text font-mono tabular-nums">
                        risk {prevRisk} → {newRisk} · confidence {prevConf ?? '—'}% → {newConf ?? '—'}%
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-muted">
                    {formatUtcClock(entry.at_asof)}
                  </span>
                </div>
                {entry.note && (
                  <p className="text-slate-200 italic">Note: “{entry.note}”</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
