const colors = {
  neutral: 'var(--accent)',
  warning: 'var(--warning)',
  danger: 'var(--negative)',
  positive: 'var(--positive)'
};

export function ProgressBar({ value, state = 'neutral', className = '' }) {
  const width = Math.max(0, Math.min(Number(value || 0), 100));
  return (
    <div className={`h-2.5 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--bg-input)] ${className}`}>
      <div
        className="h-full rounded-full shadow-[0_0_18px_var(--accent-glow)] transition-all duration-500"
        style={{ width: `${width}%`, background: colors[state] || colors.neutral }}
      />
    </div>
  );
}
