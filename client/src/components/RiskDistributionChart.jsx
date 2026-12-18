import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function buildChartData(zones = []) {
  return zones.map((zone) => {
    const byCat = { equipment: 0, activity: 0, environmental: 0 };
    for (const cond of zone.conditions || []) {
      if (cond.category in byCat) {
        byCat[cond.category] = Math.max(byCat[cond.category], cond.contribution || 0);
      }
    }
    const baseSum = byCat.equipment + byCat.activity + byCat.environmental;
    const bonus = zone.compound_active ? Math.max(0, (zone.risk_score || 0) - baseSum) : 0;

    return {
      zone: zone.zone_id,
      name: zone.name,
      equipment: byCat.equipment,
      activity: byCat.activity,
      environmental: byCat.environmental,
      bonus,
      total: zone.risk_score || 0,
    };
  });
}

export default function RiskDistributionChart({ zones = [] }) {
  const data = buildChartData(zones);
  const canRenderResponsive = typeof window !== 'undefined';

  return (
    <section
      aria-label="Score composition by zone"
      className="rounded-lg border border-border bg-surface p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-text">Score Composition by Zone</h2>
          <p className="text-xs text-muted">
            Per-zone category contributions (equipment 30, activity 25, environmental 30) plus compound correlation bonus (15)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#d87849]" />
            Equipment
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#6f8fbb]" />
            Activity
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#559477]" />
            Environmental
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#c9bba7]" />
            Compound Bonus
          </span>
        </div>
      </div>

      {canRenderResponsive ? (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
            >
              <CartesianGrid stroke="#e7e0d5" strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                tick={{ fill: '#77766f', fontSize: 11 }}
                stroke="#d8d0c3"
              />
              <YAxis
                type="category"
                dataKey="zone"
                width={68}
                tick={{ fill: '#4b4a44', fontSize: 11 }}
                stroke="#d8d0c3"
              />
              <Tooltip
                cursor={{ fill: 'rgba(240, 120, 67, 0.08)' }}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #d8d0c3',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: '#20242a',
                }}
              />
              <Bar dataKey="equipment" stackId="risk" fill="#d87849" name="Equipment" isAnimationActive={false} />
              <Bar dataKey="activity" stackId="risk" fill="#6f8fbb" name="Activity" isAnimationActive={false} />
              <Bar dataKey="environmental" stackId="risk" fill="#559477" name="Environmental" isAnimationActive={false} />
              <Bar dataKey="bonus" stackId="risk" fill="#c9bba7" name="Compound Bonus" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          {data.map((row) => (
            <div
              key={row.zone}
              className="rounded border border-border bg-surface-2 px-3 py-2 flex items-center justify-between"
            >
              <span className="font-mono text-accent">{row.zone}</span>
              <span className="font-mono tabular-nums text-text">{row.total} / 100</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
