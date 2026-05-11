import { useId } from 'react';
import { Bar, BarChart as ReBarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';

function MiniTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];

  return (
    <div className="chart-tooltip chart-tooltip-mini">
      <div className="chart-tooltip-label">{item.payload?.name || item.payload?.date || 'Value'}</div>
      <div className="chart-tooltip-value">{item.value}</div>
    </div>
  );
}

export function MiniBarChart({ data }) {
  const id = useId().replace(/:/g, '');
  const gradientId = `miniBarGradient${id}`;

  return (
    <div className="mini-chart-shell">
      <ResponsiveContainer>
        <ReBarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-soft)" />
              <stop offset="52%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--bg-veil-strong)" />
            </linearGradient>
          </defs>
          <XAxis dataKey="name" hide />
          <Tooltip cursor={false} content={<MiniTooltip />} />
          <Bar dataKey="amount" fill={`url(#${gradientId})`} radius={[10, 10, 6, 6]} animationDuration={700} maxBarSize={20} />
        </ReBarChart>
      </ResponsiveContainer>
    </div>
  );
}
