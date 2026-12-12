import { WINDOW_OPTIONS } from '../../../shared/catalog.js';
import { formatUtcClock } from '../utils/format.js';
import { ActivityIcon, AlertTriangleIcon, ClockIcon } from './Icons.jsx';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', path: '/' },
  { id: 'incidents', label: 'Incidents', path: '/incidents' },
  { id: 'simulator', label: 'Simulator', path: '/simulator' },
];

export default function AppHeader({
  asOf,
  windowMinutes,
  onWindowChange,
  windowUpdating = false,
  openAlertCount = 0,
  activeView = 'overview',
  onNavigate,
  errorMessage = null,
  onDismissError,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="flex items-center gap-2 text-text hover:text-accent transition-colors"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-accent-bg border border-accent/40 text-accent">
                <ActivityIcon className="w-4 h-4" />
              </span>
              <span className="text-lg font-semibold tracking-tight">
                Compound Risk Monitor
              </span>
            </a>

            <span className="inline-flex items-center rounded border border-amber-500/50 bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-amber-200 uppercase">
              SIMULATED DATA · SYNTHETIC EVENTS
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div
              className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-1.5"
              title="Server watermark timestamp (as_of)"
            >
              <ClockIcon className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="text-muted uppercase tracking-wider text-[11px]">
                as_of
              </span>
              <span className="font-mono tabular-nums text-text font-medium">
                {formatUtcClock(asOf)}
              </span>
            </div>

            <label className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-2.5 py-1">
              <span className="text-muted text-[11px] uppercase tracking-wider">
                Window
              </span>
              <select
                aria-label="Correlation time window (minutes)"
                value={windowMinutes}
                disabled={windowUpdating}
                onChange={(e) => onWindowChange(Number(e.target.value))}
                className="bg-surface text-text font-mono tabular-nums text-xs rounded border border-border-strong px-2 py-0.5 cursor-pointer disabled:opacity-60"
              >
                {WINDOW_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} min
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <nav aria-label="Primary" className="flex items-center gap-1 border-t border-border/60 pt-2">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <a
                key={item.id}
                href={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.path);
                }}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-accent-bg text-sky-100 border border-accent/50'
                    : 'text-muted hover:text-text hover:bg-surface-2 border border-transparent'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'incidents' && openAlertCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-risk-critical-bg text-risk-critical-text border border-risk-critical-border text-xs font-mono tabular-nums">
                    {openAlertCount}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-md border border-risk-high-border bg-risk-high-bg/50 px-3 py-2 text-xs text-risk-high-text"
          >
            <div className="flex items-center gap-2">
              <AlertTriangleIcon className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="rounded px-2 py-0.5 text-xs font-medium border border-current/40 hover:bg-black/20"
              >
                Dismiss
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
