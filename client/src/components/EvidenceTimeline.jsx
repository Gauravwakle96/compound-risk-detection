import { CATEGORIES } from '../../../shared/catalog.js';
import {
  formatAgeFromAsOf,
  formatCategoryLabel,
  formatSignalLabel,
  formatUtcTimeShort,
} from '../utils/format.js';
import CategoryChip, { CATEGORY_THEME } from './CategoryChip.jsx';
import StatusChip from './StatusChip.jsx';

function buildMinuteTicks(domainStartMs, domainEndMs) {
  const totalMin = Math.max(1, (domainEndMs - domainStartMs) / 60000);
  const stepMin =
    totalMin <= 6 ? 1 : totalMin <= 14 ? 2 : totalMin <= 35 ? 5 : totalMin <= 70 ? 10 : 15;
  const ticks = [];
  const totalSpanMs = Math.max(1, domainEndMs - domainStartMs);

  // Build ticks backwards from as_of (0m) to keep labels crisp and aligned
  for (let m = 0; m <= totalMin; m += stepMin) {
    const ms = domainEndMs - m * 60000;
    if (ms < domainStartMs) break;
    const pct = ((ms - domainStartMs) / totalSpanMs) * 100;
    ticks.push({
      key: m,
      pct,
      label: m === 0 ? 'as_of' : `-${m}m`,
    });
  }
  return ticks.reverse();
}

export default function EvidenceTimeline({ evidence = [], asOf, windowMinutes = 30 }) {
  const asOfMs = asOf ? Date.parse(asOf) : null;
  if (!asOfMs || !Number.isFinite(asOfMs) || evidence.length === 0) {
    return (
      <section className="rounded-lg border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-text">Evidence Timeline</h3>
        <p className="text-xs text-muted mt-1">No timestamped evidence to plot.</p>
      </section>
    );
  }

  const timestamps = evidence
    .map((e) => Date.parse(e.timestamp))
    .filter((t) => Number.isFinite(t));

  const earliestMs = Math.min(...timestamps);
  const rawSpanMs = Math.max(60000, asOfMs - earliestMs);
  const marginMs = Math.max(60000, Math.round(rawSpanMs * 0.2));
  const domainStartMs = earliestMs - marginMs;
  const domainEndMs = asOfMs;
  const totalSpanMs = Math.max(60000, domainEndMs - domainStartMs);

  const windowStartMs = asOfMs - windowMinutes * 60000;
  const windowMarkerInside = windowStartMs >= domainStartMs && windowStartMs <= domainEndMs;
  const windowExtendsBeforeAxis = windowStartMs < domainStartMs;

  // Unclamped 0..100 mapping so boundary events (ms === windowStartMs) sit centered on the marker line
  const toPct = (ms) =>
    Math.max(0, Math.min(100, ((ms - domainStartMs) / totalSpanMs) * 100));

  const shadeLeftPct = windowMarkerInside ? toPct(windowStartMs) : 0;
  const shadeWidthPct = Math.max(0, 100 - shadeLeftPct);
  const ticks = buildMinuteTicks(domainStartMs, domainEndMs);

  return (
    <section
      aria-label="Evidence timeline with active correlation window shaded"
      className="rounded-lg border border-border bg-surface p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-text">Evidence Timeline</h3>
          <p className="text-[11px] text-muted">
            Evidence span up to <span className="font-mono text-text">{formatUtcTimeShort(asOf)}</span>
            {' · '}shaded {windowMinutes}-minute correlation window
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
          {CATEGORIES.map((cat) => (
            <span key={cat} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: CATEGORY_THEME[cat].hex }}
              />
              {formatCategoryLabel(cat)}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface-2 px-3 py-3 overflow-hidden">
        <div className="flex items-stretch gap-3">
          {/* Category lane labels on the left */}
          <div className="w-24 shrink-0 pt-7 pb-6 flex flex-col justify-between gap-2.5">
            {CATEGORIES.map((category) => (
              <div
                key={category}
                className={`h-6 flex items-center text-[11px] font-medium ${CATEGORY_THEME[category].textClass}`}
              >
                {formatCategoryLabel(category)}
              </div>
            ))}
          </div>

          {/* Shared coordinate plot area so shading, marker, dots, and ticks align identically */}
          <div className="relative flex-1 min-w-0 pl-2 pr-8 pt-7 pb-1">
            <div className="relative">
              {/* Shaded active correlation window */}
              <div
                data-testid="shaded-window"
                className="absolute -top-7 bottom-5 bg-accent/10 pointer-events-none"
                style={{
                  left: `${shadeLeftPct}%`,
                  width: `${shadeWidthPct}%`,
                }}
              />

              {/* Vertical window start marker ONLY when it falls inside the axis */}
              {windowMarkerInside && (
                <div
                  data-testid="window-start-marker"
                  className="absolute -top-7 bottom-5 border-l-2 border-dashed border-accent pointer-events-none z-10"
                  style={{ left: `${shadeLeftPct}%` }}
                >
                  <span className="absolute top-1 left-1.5 rounded bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-accent whitespace-nowrap border border-accent/40">
                    Window start (-{windowMinutes}m)
                  </span>
                </div>
              )}

              {/* Left-edge note when window extends before the zoomed axis */}
              {windowExtendsBeforeAxis && (
                <div className="absolute -top-5.5 left-0 text-[10px] font-medium text-accent/90 whitespace-nowrap pointer-events-none">
                  ← window extends {windowMinutes} min back
                </div>
              )}

              {/* 3 non-overlapping horizontal category lanes */}
              <div className="relative space-y-2.5 py-1">
                {CATEGORIES.map((category) => {
                  const catItems = evidence.filter((item) => item.category === category);
                  const theme = CATEGORY_THEME[category];

                  return (
                    <div key={category} className="relative h-6 flex items-center">
                      <div className="w-full h-px bg-border-strong/70" />
                      {catItems.map((item) => {
                        const ms = Date.parse(item.timestamp);
                        const leftPct = Number.isFinite(ms) ? toPct(ms) : 50;
                        const outsideWindow = Number.isFinite(ms) && ms < windowStartMs;
                        const idx = evidence.findIndex((e) => e.event_id === item.event_id) + 1;
                        const isDimmed =
                          outsideWindow || item.state === 'expired' || item.state === 'resolved';

                        return (
                          <div
                            key={item.event_id}
                            title={`${formatSignalLabel(item.signal_type)} (${item.state}${outsideWindow ? ', outside window' : ''}) · ${formatUtcTimeShort(item.timestamp)}`}
                            style={{ left: `${leftPct}%` }}
                            className="absolute -translate-x-1/2 flex items-center z-10"
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-full border-2 shadow ${theme.dotClass} ${
                                outsideWindow ? 'ring-2 ring-slate-500/70 ring-offset-1 ring-offset-surface-2' : ''
                              } ${isDimmed ? 'opacity-55' : ''}`}
                            />
                            <span
                              className={`absolute left-full ml-1 font-mono text-[10px] px-1 rounded whitespace-nowrap border ${
                                outsideWindow
                                  ? 'bg-slate-900/90 text-slate-400 border-slate-600 border-dashed'
                                  : 'bg-surface/95 text-slate-100 border-border'
                              }`}
                            >
                              #{idx}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Minute ticks */}
              <div className="relative h-5 mt-1 border-t border-border/60">
                {ticks.map((t) => (
                  <div
                    key={t.key}
                    style={{ left: `${t.pct}%` }}
                    className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
                  >
                    <span className="h-1.5 w-px bg-border-strong" />
                    <span className="font-mono tabular-nums text-[10px] text-muted whitespace-nowrap">
                      {t.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {evidence.map((item, idx) => {
          const ms = Date.parse(item.timestamp);
          const outsideWindow = Number.isFinite(ms) && ms < windowStartMs;
          return (
            <div
              key={item.event_id}
              className="rounded border border-border bg-surface-2 px-2.5 py-2 text-xs flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-1">
                <div className="font-medium text-text truncate">
                  <span className="font-mono text-accent mr-1">#{idx + 1}</span>
                  {formatSignalLabel(item.signal_type)}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted font-mono tabular-nums">
                  <CategoryChip category={item.category} />
                  <span>{formatAgeFromAsOf(item.timestamp, asOf)}</span>
                  {outsideWindow && (
                    <span className="text-slate-400">(outside window)</span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <StatusChip variant={item.state} />
                {item.is_late && <StatusChip variant="late" />}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
