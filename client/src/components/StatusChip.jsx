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
    classes: 'bg-transparent text-text border-border-strong',
    Icon: ActivityIcon,
  },
  resolved: {
    label: 'Resolved',
    classes: 'bg-[#e9f5ef] text-[#235740] border-[#b9dccd]',
    Icon: CheckCircleIcon,
  },
  expired: {
    label: 'Expired',
    classes: 'bg-[#f2efe9] text-muted border-[#d6cec2]',
    Icon: ClockIcon,
  },
  superseded: {
    label: 'Superseded (replaced by newer reading)',
    classes: 'bg-[#edf2f9] text-[#2f4f77] border-[#c9d6e8]',
    Icon: ActivityIcon,
  },
  // Late tag
  late: {
    label: 'Late',
    classes: 'bg-[#fbf2df] text-[#8a611a] border-[#e4cd9c]',
    Icon: ClockIcon,
  },
  // Feed status
  ok: {
    label: 'OK',
    classes: 'bg-[#e9f5ef] text-[#235740] border-[#b9dccd]',
    Icon: CheckCircleIcon,
  },
  stale: {
    label: 'Stale',
    classes: 'bg-[#fbf2df] text-[#8a611a] border-[#e4cd9c]',
    Icon: ClockIcon,
  },
  degraded: {
    label: 'Degraded',
    classes: 'bg-[#fbf2df] text-[#8a611a] border-[#e4cd9c]',
    Icon: AlertTriangleIcon,
  },
  missing: {
    label: 'Missing',
    classes: 'bg-[#fbf9f5] text-muted border-[#d6cec2] border-dashed',
    Icon: ClockIcon,
  },
  // Alert lifecycle statuses
  alert_active: {
    label: 'Open',
    classes: 'bg-[#edf2f9] text-[#2f4f77] border-[#c9d6e8]',
    Icon: AlertTriangleIcon,
  },
  acknowledged: {
    label: 'Acknowledged',
    classes: 'bg-[#edf2f9] text-[#2f4f77] border-[#c9d6e8]',
    Icon: EyeIcon,
  },
  investigating: {
    label: 'Investigating',
    classes: 'bg-[#fbf2df] text-[#8a611a] border-[#e4cd9c]',
    Icon: ActivityIcon,
  },
  closed: {
    label: 'Closed',
    classes: 'bg-[#f2efe9] text-muted border-[#d6cec2]',
    Icon: CheckCircleIcon,
  },
  // Reading states
  normal: {
    label: 'Normal',
    classes: 'bg-[#e9f5ef] text-[#235740] border-[#b9dccd]',
    Icon: CheckCircleIcon,
  },
  watch: {
    label: 'Watch',
    classes: 'bg-[#fbf2df] text-[#8a611a] border-[#e4cd9c]',
    Icon: EyeIcon,
  },
  anomaly: {
    label: 'Anomaly',
    classes: 'bg-[#fbebea] text-[#a8332c] border-[#e8b5b1]',
    Icon: AlertTriangleIcon,
  },
};

export default function StatusChip({ variant, labelOverride, title }) {
  const cfg = VARIANT_MAP[variant] || {
    label: String(variant || 'unknown'),
    classes: 'bg-surface-2 text-muted border-border',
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
