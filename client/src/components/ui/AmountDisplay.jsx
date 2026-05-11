import { currency } from '../../lib/formatters';

export function AmountDisplay({ amount, type, className = '', signed = true }) {
  const value =
    type === 'earning' ? Number(amount || 0) : type === 'spending' || type === 'transfer' ? -Number(amount || 0) : Number(amount || 0);
  const color =
    value > 0 ? 'text-[var(--positive)]' : value < 0 ? 'text-[var(--negative)]' : 'text-[var(--text-secondary)]';
  return <span className={`mono-number ${color} ${className}`}>{currency(value, { sign: signed })}</span>;
}
