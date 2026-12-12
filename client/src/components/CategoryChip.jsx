import { formatCategoryLabel } from '../utils/format.js';

export const CATEGORY_THEME = {
  equipment: {
    hex: '#38bdf8',
    dotClass: 'bg-sky-400 border-sky-200',
    chipClass: 'bg-sky-950/50 text-sky-200 border-sky-500/50',
    textClass: 'text-sky-300',
  },
  activity: {
    hex: '#a78bfa',
    dotClass: 'bg-violet-400 border-violet-200',
    chipClass: 'bg-violet-950/50 text-violet-200 border-violet-500/50',
    textClass: 'text-violet-300',
  },
  environmental: {
    hex: '#2dd4bf',
    dotClass: 'bg-teal-400 border-teal-200',
    chipClass: 'bg-teal-950/50 text-teal-200 border-teal-500/50',
    textClass: 'text-teal-300',
  },
};

export default function CategoryChip({ category, suffix = null }) {
  const theme = CATEGORY_THEME[category] || {
    chipClass: 'bg-surface-2 text-slate-200 border-border-strong',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${theme.chipClass}`}
    >
      <span>{formatCategoryLabel(category)}</span>
      {suffix && <span className="text-slate-200">{suffix}</span>}
    </span>
  );
}
