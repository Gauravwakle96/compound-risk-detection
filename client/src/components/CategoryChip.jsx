import { formatCategoryLabel } from '../utils/format.js';

export const CATEGORY_THEME = {
  equipment: {
    hex: '#c05c2d',
    dotClass: 'bg-[#c05c2d] border-[#efc4ad]',
    chipClass: 'bg-[#fdeee5] text-[#8c3414] border-[#efc4ad]',
    textClass: 'text-[#a9421a]',
  },
  activity: {
    hex: '#4f74a3',
    dotClass: 'bg-[#4f74a3] border-[#c9d6e8]',
    chipClass: 'bg-[#edf2f9] text-[#2f4f77] border-[#c9d6e8]',
    textClass: 'text-[#3d6b9d]',
  },
  environmental: {
    hex: '#3f7f66',
    dotClass: 'bg-[#3f7f66] border-[#b9dccd]',
    chipClass: 'bg-[#e9f5ef] text-[#235740] border-[#b9dccd]',
    textClass: 'text-[#2f7d5c]',
  },
};

export default function CategoryChip({ category, suffix = null }) {
  const theme = CATEGORY_THEME[category] || {
    chipClass: 'bg-surface-2 text-text border-border-strong',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${theme.chipClass}`}
    >
      <span>{formatCategoryLabel(category)}</span>
      {suffix && <span className="text-muted">{suffix}</span>}
    </span>
  );
}
