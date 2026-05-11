const variants = {
  primary: 'button-primary',
  secondary: 'button-secondary',
  ghost: 'button-ghost',
  danger: 'button-danger'
};

export function Button({
  children,
  variant = 'primary',
  className = '',
  type = 'button',
  icon: Icon,
  ...props
}) {
  return (
    <button
      type={type}
      className={`button-base inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    >
      {Icon ? <Icon size={16} strokeWidth={2.2} /> : null}
      {children}
    </button>
  );
}
