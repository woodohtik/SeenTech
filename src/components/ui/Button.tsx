import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /**
   * 'auth': the sign-in pages' main button (seen-auth-page-polish-task.md) -- Seen's gradient, a 2px lift and a
   * shine on hover, smaller when pressed, one line of words while loading. Every other button keeps 'default'.
   */
  appearance?: 'default' | 'auth';
}

const AUTH = cn(
  'seen-lift seen-shine whitespace-nowrap text-white transition-[transform,box-shadow,filter] duration-200',
  'bg-gradient-to-b from-[color-mix(in_srgb,var(--brand)_82%,white)] via-brand to-[color-mix(in_srgb,var(--brand)_78%,black)]',
  'shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_6px_14px_color-mix(in_srgb,var(--brand)_20%,transparent)]',
  'hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_12px_24px_color-mix(in_srgb,var(--brand)_30%,transparent)]',
  'active:translate-y-0 active:scale-[.98] disabled:hover:translate-y-0 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand/40',
);

// Three heights (seen-full-live-audit-2026-12-02-task.md, T3): 48 the primary
// button, as tall as a field; 44 the rest -- the touch target the codebase
// keeps for its 40+ audience; 36 inside a table, its press area still 44.
const sizeClasses: Record<ButtonSize, string> = {
  md: 'px-5 text-base rounded-2xl gap-2',
  sm: "h-9 px-3.5 text-sm rounded-xl gap-1.5 relative after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']",
};
const mdHeight = (variant: ButtonVariant) => (variant === 'primary' ? 'h-12' : 'h-11');

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand/90 shadow-lg shadow-brand/10',
  secondary: 'bg-surface text-content border border-border hover:border-brand hover:text-brand',
  ghost: 'bg-transparent text-content-muted hover:text-content hover:bg-surface-muted',
  danger: 'bg-danger text-white hover:bg-danger/90 shadow-lg shadow-danger/10',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  variant = 'primary',
  size = 'md',
  loading = false,
  appearance = 'default',
  disabled,
  className,
  children,
  ...props
}, ref) => {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-bold transition-colors duration-200 disabled:opacity-70 disabled:cursor-not-allowed',
        sizeClasses[size],
        size === 'md' && mdHeight(variant),
        appearance === 'auth' && variant === 'primary' ? AUTH : variantClasses[variant],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="animate-spin" size={size === 'sm' ? 16 : 20} />}
      {children}
    </button>
  );
});

Button.displayName = 'Button';
