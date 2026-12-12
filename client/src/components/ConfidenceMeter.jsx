export default function ConfidenceMeter({ score, compact = false }) {
  const hasScore = typeof score === 'number' && Number.isFinite(score);
  const clamped = hasScore ? Math.max(0, Math.min(100, score)) : 0;

  let barTone = 'bg-emerald-400';
  let textTone = 'text-slate-100';
  if (!hasScore) {
    barTone = 'bg-slate-600';
    textTone = 'text-muted';
  } else if (clamped < 60) {
    barTone = 'bg-amber-400';
    textTone = 'text-amber-200';
  } else if (clamped < 90) {
    barTone = 'bg-sky-400';
    textTone = 'text-sky-100';
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-md border border-border-strong bg-transparent ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
      aria-label={hasScore ? `Data confidence ${clamped}%` : 'Data confidence unavailable'}
    >
      <span className="text-muted font-medium">Confidence</span>
      <div
        className="w-16 h-1.5 rounded-full bg-surface-3 overflow-hidden border border-border"
        role="progressbar"
        aria-valuenow={hasScore ? clamped : 0}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full transition-all duration-200 ${barTone}`}
          style={{ width: `${hasScore ? clamped : 0}%` }}
        />
      </div>
      <span className={`font-mono tabular-nums font-semibold ${textTone}`}>
        {hasScore ? `${clamped}%` : 'No data'}
      </span>
    </div>
  );
}
