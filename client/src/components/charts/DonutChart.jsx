import { useId } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { compactCurrency } from '../../lib/formatters';

const colors = [
  'var(--accent)',
  'var(--positive)',
  'var(--warning)',
  'var(--negative)',
  'var(--accent-hover)',
  'var(--text-secondary)',
  'var(--text-muted)'
];

function ChartTooltip({ active, payload, valueFormatter }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{item.name}</div>
      <div className="chart-tooltip-value">{valueFormatter(item.value)}</div>
    </div>
  );
}

export function DonutChart({ data, valueFormatter = compactCurrency }) {
  const id = useId().replace(/:/g, '');
  const glowId = `donutGlow${id}`;
  const total = data.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return (
    <div className="chart-shell chart-shell-tall chart-donut-shell">
      <ResponsiveContainer>
        <PieChart>
          <defs>
            <filter id={glowId} x="-45%" y="-45%" width="190%" height="190%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="name"
            innerRadius="58%"
            outerRadius="82%"
            paddingAngle={4}
            cornerRadius={10}
            animationDuration={850}
            filter={`url(#${glowId})`}
          >
            {data.map((_, index) => (
              <Cell key={index} fill={colors[index % colors.length]} stroke="var(--bg-panel-solid)" strokeWidth={2} />
            ))}
          </Pie>
          <text className="chart-center-kicker" x="50%" y="46%" textAnchor="middle" dominantBaseline="middle">
            Total
          </text>
          <text className="chart-center-value" x="50%" y="56%" textAnchor="middle" dominantBaseline="middle">
            {valueFormatter(total)}
          </text>
          <Tooltip content={<ChartTooltip valueFormatter={valueFormatter} />} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
