import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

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
  disabled,
  className,
  children,
  ...props
}, ref) => {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-bold transition-colors duration-200 disabled:opacity-70 disabled:cursor-not-allowed',
        sizeClasses[size],
        size === 'md' && mdHeight(variant),
        variantClasses[variant],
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
