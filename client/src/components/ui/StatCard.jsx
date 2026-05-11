import CountUp from 'react-countup';
import { Card } from './Card';
import { currency } from '../../lib/formatters';

export function StatCard({ label, value, trend, tone = 'neutral', prefixCurrency = true }) {
  const colors = {
    neutral: 'text-[var(--text-primary)]',
    positive: 'text-[var(--positive)]',
    negative: 'text-[var(--negative)]',
    accent: 'text-[var(--accent)]'
  };
  const numeric = Number(value || 0);

  return (
    <Card className="metric-card p-5">
      <div className="section-kicker">{label}</div>
      <div className={`mono-number text-3xl font-semibold ${colors[tone] || colors.neutral}`}>
        <CountUp
          end={numeric}
          duration={0.8}
          decimals={2}
          formattingFn={(val) => (prefixCurrency ? currency(val) : val.toLocaleString())}
        />
      </div>
      {trend ? <div className="mt-2 text-sm text-[var(--text-secondary)]">{trend}</div> : null}
    </Card>
  );
}
