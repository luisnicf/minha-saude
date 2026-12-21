import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/* --- Cartões de Vidro (Modern Glass) --- */
interface GlassCardProps {
  children: ReactNode;
  className?: string;
  variant?: 'default' | 'strong' | 'subtle';
  as?: 'div' | 'section' | 'article';
  ariaLabel?: string;
}

export function GlassCard({
  children,
  className = '',
  variant = 'default',
  as = 'div',
  ariaLabel,
}: GlassCardProps) {
  const baseClass =
    variant === 'strong'
      ? 'ms-glass-strong'
      : variant === 'subtle'
        ? 'ms-glass-subtle'
        : 'ms-glass-card';

  const classes = `rounded-2xl p-4 transition-colors duration-200 ${baseClass} ${className}`.trim();

  if (as === 'section') {
    return (
      <section aria-label={ariaLabel} className={classes}>
        {children}
      </section>
    );
  }
  if (as === 'article') {
    return (
      <article aria-label={ariaLabel} className={classes}>
        {children}
      </article>
    );
  }
  return (
    <div aria-label={ariaLabel} className={classes}>
      {children}
    </div>
  );
}

/* --- Botão padronizado Modern Glass --- */
interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function GlassButton({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: GlassButtonProps) {
  const variantClasses: Record<NonNullable<GlassButtonProps['variant']>, string> =
    {
      primary:
        'bg-primary text-primary-foreground shadow-soft hover:bg-primary-container',
      secondary:
        'ms-glass-subtle text-on-surface hover:bg-surface-container-high/80',
      ghost:
        'text-on-surface-variant hover:bg-surface-container/70 hover:text-on-surface',
      danger: 'bg-tint-coral text-coral hover:bg-coral-container/80',
    };

  const sizeClasses =
    size === 'sm'
      ? 'min-h-[38px] px-3.5 py-1.5 text-xs'
      : 'min-h-[44px] px-4 py-2 text-xs sm:text-sm';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses} ${className}`.trim()}
      {...rest}
    />
  );
}

/* --- Cabeçalho de Seção --- */
interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function SectionHeader({
  title,
  subtitle,
  icon,
  action,
}: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tint-sage/90 text-primary">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate font-display text-base text-on-surface sm:text-lg">
            {title}
          </h2>
          {subtitle && (
            <p className="truncate text-xs text-on-surface-variant">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* --- Indicador Clínico Compacto --- */
interface ClinicalIndicatorCardProps {
  label: string;
  value: string;
  meta?: string | null;
  icon: ReactNode;
  tone?: 'sage' | 'coral' | 'slate' | 'lavender';
  to?: string;
  alert?: boolean;
}

const TONE_ICON_STYLES: Record<
  NonNullable<ClinicalIndicatorCardProps['tone']>,
  string
> = {
  sage: 'bg-tint-sage text-primary',
  coral: 'bg-tint-coral text-coral',
  slate: 'bg-tint-slate text-tertiary',
  lavender: 'bg-tint-lavender text-secondary',
};

export function ClinicalIndicatorCard({
  label,
  value,
  meta,
  icon,
  tone = 'sage',
  to,
  alert = false,
}: ClinicalIndicatorCardProps) {
  const inner = (
    <div
      className={`ms-glass-card flex h-full flex-col justify-between gap-2.5 rounded-2xl p-3.5 text-left transition-all duration-150 ${
        to ? 'hover:-translate-y-0.5 hover:bg-surface-container-lowest/90' : ''
      } ${alert ? 'ring-1 ring-coral/35' : ''}`.trim()}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
          {label}
        </span>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${TONE_ICON_STYLES[tone]}`}
        >
          {icon}
        </span>
      </div>

      <div className="space-y-0.5">
        <p className="line-clamp-2 text-sm font-semibold text-on-surface sm:text-base">
          {value}
        </p>
        {meta && (
          <p className="truncate text-[11px] text-on-surface-variant">{meta}</p>
        )}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block h-full">
        {inner}
      </Link>
    );
  }
  return inner;
}

/* --- Campo de formulário Modern Glass --- */
interface GlassFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: ReactNode;
}

export function GlassField({
  label,
  htmlFor,
  hint,
  children,
}: GlassFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-on-surface"
      >
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-on-surface-variant">{hint}</p>}
    </div>
  );
}

/* --- Estado Vazio Modern Glass --- */
interface GlassEmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function GlassEmptyState({
  icon,
  title,
  description,
  action,
}: GlassEmptyStateProps) {
  return (
    <div className="ms-glass-subtle flex flex-col items-center justify-center rounded-2xl px-5 py-6 text-center">
      {icon && (
        <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-tint-sage/80 text-primary">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-on-surface">{title}</p>
      {description && (
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-on-surface-variant">
          {description}
        </p>
      )}
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  );
}

/* --- Item de Lista Modern Glass --- */
interface GlassListItemProps {
  icon?: ReactNode;
  title: string;
  subtitle?: string | null;
  trailing?: ReactNode;
  to?: string;
}

export function GlassListItem({
  icon,
  title,
  subtitle,
  trailing,
  to,
}: GlassListItemProps) {
  const content = (
    <div className="ms-glass-subtle flex min-h-[54px] items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-surface-container-lowest/80">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {icon && <div className="shrink-0">{icon}</div>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-on-surface">
            {title}
          </p>
          {subtitle && (
            <p className="truncate text-xs text-on-surface-variant">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block">
        {content}
      </Link>
    );
  }
  return content;
}
