const variants = {
  neutral: 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
  accent: 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]',
  positive: 'border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]',
  negative: 'border-[var(--negative-border)] bg-[var(--negative-muted)] text-[var(--negative)]',
  warning: 'border-[var(--warning-border)] bg-[var(--warning-muted)] text-[var(--warning)]'
};

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`badge-pill inline-flex h-6 items-center rounded-[var(--radius-sm)] border px-2 text-xs font-bold ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
