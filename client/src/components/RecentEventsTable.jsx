import {
  formatAgeFromAsOf,
  formatReadingValue,
  formatSignalLabel,
  formatUtcTimeShort,
} from '../utils/format.js';
import StatusChip from './StatusChip.jsx';

export default function RecentEventsTable({ events = [], asOf }) {
  return (
    <section className="rounded-lg border border-border bg-surface overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-text">Recent Events</h2>
          <p className="text-xs text-muted">
            Latest {events.length} accepted readings (newest first, ages relative to as_of)
          </p>
        </div>
      </div>

      {events.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-muted">
          No events ingested yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-2 text-[11px] uppercase tracking-wider text-muted">
                <th className="py-2 px-3 font-semibold">Time (UTC)</th>
                <th className="py-2 px-3 font-semibold">Zone / Machine</th>
                <th className="py-2 px-3 font-semibold">Signal</th>
                <th className="py-2 px-3 font-semibold">Value</th>
                <th className="py-2 px-3 font-semibold">z-score</th>
                <th className="py-2 px-3 font-semibold">State</th>
                <th className="py-2 px-3 font-semibold">Quality</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {events.map((evt) => (
                <tr key={evt.event_id} className="hover:bg-surface-2/50">
                  <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums">
                    <div className="text-text">{formatUtcTimeShort(evt.timestamp)}</div>
                    <div className="text-[11px] text-muted">
                      {formatAgeFromAsOf(evt.timestamp, asOf)}
                    </div>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap font-mono">
                    <span className="text-accent">{evt.zone_id}</span>
                    <span className="text-muted"> · {evt.machine_id}</span>
                  </td>
                  <td className="py-2 px-3">
                    <div className="text-text font-medium">
                      {formatSignalLabel(evt.signal_type)}
                    </div>
                    <div className="text-[11px] text-muted capitalize">{evt.category}</div>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-text">
                    {formatReadingValue(evt.value, evt.unit)}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-muted">
                    {evt.z_score !== null && evt.z_score !== undefined ? evt.z_score : '—'}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <StatusChip variant={evt.reading_state} />
                      {evt.is_late && <StatusChip variant="late" />}
                    </div>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap font-mono text-[11px] text-muted">
                    {evt.data_quality}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
