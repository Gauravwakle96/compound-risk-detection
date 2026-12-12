import {
  AlertTriangleIcon,
  FlameIcon,
  OctagonAlertIcon,
  ShieldCheckIcon,
} from './Icons.jsx';

const RISK_CONFIG = {
  low: {
    label: 'LOW',
    classes: 'bg-risk-low-bg text-risk-low-text border-risk-low-border',
    Icon: ShieldCheckIcon,
  },
  medium: {
    label: 'MEDIUM',
    classes: 'bg-risk-medium-bg text-risk-medium-text border-risk-medium-border',
    Icon: AlertTriangleIcon,
  },
  high: {
    label: 'HIGH',
    classes: 'bg-risk-high-bg text-risk-high-text border-risk-high-border',
    Icon: FlameIcon,
  },
  critical: {
    label: 'CRITICAL',
    classes: 'bg-risk-critical-bg text-risk-critical-text border-risk-critical-border',
    Icon: OctagonAlertIcon,
  },
};

export default function RiskBadge({ level = 'low', score, compact = false }) {
  const cfg = RISK_CONFIG[level] || RISK_CONFIG.low;
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold tracking-wide ${cfg.classes} ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
      aria-label={`Risk ${cfg.label}${score !== undefined && score !== null ? `, score ${score}` : ''}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>RISK {cfg.label}</span>
      {score !== undefined && score !== null && (
        <span className="font-mono tabular-nums pl-1 border-l border-current/30">
          {score}
        </span>
      )}
    </span>
  );
}
