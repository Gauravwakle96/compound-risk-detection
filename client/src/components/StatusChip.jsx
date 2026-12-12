import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
} from './Icons.jsx';

const VARIANT_MAP = {
  // Evidence states: neutral outline for active; colour only for exceptions
  active: {
    label: 'Active',
    classes: 'bg-transparent text-slate-200 border-border-strong',
    Icon: ActivityIcon,
  },
  resolved: {
    label: 'Resolved',
    classes: 'bg-emerald-950/70 text-emerald-200 border-emerald-500/50',
    Icon: CheckCircleIcon,
  },
  expired: {
    label: 'Expired',
    classes: 'bg-slate-800/80 text-slate-300 border-slate-600',
    Icon: ClockIcon,
  },
  superseded: {
    label: 'Superseded (replaced by newer reading)',
    classes: 'bg-violet-950/50 text-violet-200 border-violet-400/50',
    Icon: ActivityIcon,
  },
  // Late tag
  late: {
    label: 'Late',
    classes: 'bg-amber-950/70 text-amber-200 border-amber-500/60',
    Icon: ClockIcon,
  },
  // Feed status
  ok: {
    label: 'OK',
    classes: 'bg-emerald-950/60 text-emerald-200 border-emerald-600/50',
    Icon: CheckCircleIcon,
  },
  stale: {
    label: 'Stale',
    classes: 'bg-amber-950/70 text-amber-200 border-amber-500/60',
    Icon: ClockIcon,
  },
  degraded: {
    label: 'Degraded',
    classes: 'bg-orange-950/70 text-orange-200 border-orange-500/60',
    Icon: AlertTriangleIcon,
  },
  missing: {
    label: 'Missing',
    classes: 'bg-slate-900 text-slate-300 border-slate-600 border-dashed',
    Icon: ClockIcon,
  },
  // Alert lifecycle statuses
  alert_active: {
    label: 'Open',
    classes: 'bg-sky-950/40 text-sky-200 border-sky-500/40',
    Icon: AlertTriangleIcon,
  },
  acknowledged: {
    label: 'Acknowledged',
    classes: 'bg-sky-950/70 text-sky-200 border-sky-500/60',
    Icon: EyeIcon,
  },
  investigating: {
    label: 'Investigating',
    classes: 'bg-amber-950/70 text-amber-200 border-amber-500/60',
    Icon: ActivityIcon,
  },
  closed: {
    label: 'Closed',
    classes: 'bg-slate-800 text-slate-300 border-slate-600',
    Icon: CheckCircleIcon,
  },
  // Reading states
  normal: {
    label: 'Normal',
    classes: 'bg-emerald-950/50 text-emerald-200 border-emerald-600/40',
    Icon: CheckCircleIcon,
  },
  watch: {
    label: 'Watch',
    classes: 'bg-amber-950/60 text-amber-200 border-amber-500/50',
    Icon: EyeIcon,
  },
  anomaly: {
    label: 'Anomaly',
    classes: 'bg-rose-950/70 text-rose-200 border-rose-500/60',
    Icon: AlertTriangleIcon,
  },
};

export default function StatusChip({ variant, labelOverride, title }) {
  const cfg = VARIANT_MAP[variant] || {
    label: String(variant || 'unknown'),
    classes: 'bg-surface-2 text-slate-300 border-border',
    Icon: ActivityIcon,
  };
  const Icon = cfg.Icon;

  return (
    <span
      title={title || cfg.label}
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium leading-tight ${cfg.classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
