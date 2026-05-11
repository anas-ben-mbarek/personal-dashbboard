import { useId } from 'react';
import { Bar, BarChart as ReBarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compactCurrency } from '../../lib/formatters';

function ChartTooltip({ active, payload, label, valueFormatter }) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value || 0;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
      <div className="chart-tooltip-value">{valueFormatter(value)}</div>
    </div>
  );
}

export function BarChart({ data, valueFormatter = compactCurrency, dataKey = 'amount', labelKey = 'date' }) {
  const id = useId().replace(/:/g, '');
  const gradientId = `barGradient${id}`;
  const glowId = `barGlow${id}`;

  return (
    <div className="chart-shell chart-shell-tall">
      <ResponsiveContainer>
        <ReBarChart data={data} margin={{ top: 24, right: 16, left: 4, bottom: 4 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-soft)" />
              <stop offset="45%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--bg-veil-strong)" />
            </linearGradient>
            <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="0" vertical={false} />
          <XAxis
            dataKey={labelKey}
            stroke="var(--text-muted)"
            tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            stroke="var(--text-muted)"
            tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={valueFormatter}
            width={54}
          />
          <Tooltip
            cursor={{ fill: 'var(--chart-cursor)' }}
            content={<ChartTooltip valueFormatter={valueFormatter} />}
          />
          <Bar
            dataKey={dataKey}
            fill={`url(#${gradientId})`}
            filter={`url(#${glowId})`}
            radius={[12, 12, 8, 8]}
            animationDuration={850}
            maxBarSize={34}
          />
        </ReBarChart>
      </ResponsiveContainer>
    </div>
  );
}
