import React, { forwardRef } from 'react';
import { cn } from '../../lib/utils';

export interface IconInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string;
  error?: string;
  startIcon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  endIcon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  containerClassName?: string;
  wrapperClassName?: string;
}

export const IconInput = forwardRef<HTMLInputElement, IconInputProps>(({
  label,
  error,
  startIcon: StartIcon,
  endIcon: EndIcon,
  containerClassName,
  wrapperClassName,
  className,
  id: idProp,
  type = 'text',
  disabled,
  required,
  ...props
}, ref) => {
  // A label is linked to its field even when the caller gave no id.
  const autoId = React.useId();
  const id = idProp ?? (label ? autoId : undefined);
  // With no label of its own and none pointing at it, the placeholder names
  // the field for screen readers (ux-ui-audit B2) -- an explicit aria-label wins.
  const fallbackName = !label && !idProp && !props['aria-label'] && !props['aria-labelledby'] && typeof props.placeholder === 'string'
    ? props.placeholder
    : undefined;
  
  // A button that is the end box itself (VoiceMicButton): it fills the box, so the box has no padding and the
  // icon's size is not put on the button (seen-home-order-login-polish-task.md, phase 3). With the 20px of an
  // icon on it, its own padding and negative margin drew it out over the field's frame.
  const fillsBox = (icon: unknown): icon is React.ReactElement<any> =>
    React.isValidElement(icon) && typeof icon.type !== 'string' && (icon.type as { fillsField?: boolean }).fillsField === true;

  const renderIcon = (icon: React.ComponentType<{ className?: string }> | React.ReactNode) => {
    if (!icon) return null;
    if (fillsBox(icon)) return React.cloneElement(icon as React.ReactElement<any>, { inField: true });
    if (React.isValidElement(icon)) {
      return React.cloneElement(icon as React.ReactElement<any>, {
        className: cn("w-5 h-5 transition-colors", (icon.props as any)?.className)
      });
    }
    if (
      typeof icon === 'function' || 
      (typeof icon === 'object' && icon !== null && ('$$typeof' in icon || 'prototype' in icon || 'render' in icon))
    ) {
      const IconComponent = icon as React.ComponentType<any>;
      return <IconComponent className="w-5 h-5 transition-colors" />;
    }
    return icon;
  };

  const hasStartIcon = !!StartIcon;
  const hasEndIcon = !!EndIcon;
  const endIsButton = fillsBox(EndIcon);

  return (
    <div className={cn("w-full text-start flex flex-col gap-1.5", containerClassName)}>
      {label && (
        <label 
          htmlFor={id} 
          className={cn(
            "block text-sm font-black uppercase px-1 transition-colors select-none",
            disabled ? "text-content-muted/80" : "text-content-muted hover:text-content",
            error ? "text-danger" : ""
          )}
        >
          {label}{required && <span className="text-danger">*</span>}
        </label>
      )}

      <div 
        className={cn(
          "group flex items-center w-full h-[var(--size-button-height,42px)] min-h-[40px] bg-surface border rounded-xl overflow-hidden transition-all duration-200",
          disabled && "opacity-50 cursor-not-allowed bg-surface-muted/30",
          error
            ? "border-danger ring-2 ring-danger/10 focus-within:ring-2 focus-within:ring-danger/20 focus-within:border-danger"
            : "border-border focus-within:ring-2 focus-within:ring-brand/20 focus-within:border-brand hover:border-content-muted",
          wrapperClassName
        )}
      >
        {/* Start Icon Wrapper: logically aligned via flex context */}
        {hasStartIcon && (
          <div 
            className={cn(
              "flex items-center justify-center h-full px-3.5 bg-surface-muted/10 border-e transition-all duration-200",
              error
                ? "text-danger border-danger/20 bg-[var(--seen-danger-bg)]"
                : "text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand bg-surface-muted/20"
            )}
          >
            {renderIcon(StartIcon)}
          </div>
        )}

        {/* Input area -- aria-invalid/aria-describedby default from `error`+`id` so callers don't need to wire them by hand; an explicit value in ...props still wins. */}
        <input
          ref={ref}
          id={id}
          type={type}
          disabled={disabled}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error && id ? `${id}-error` : undefined}
          aria-label={fallbackName}
          className={cn(
            "flex-1 h-full min-w-0 bg-transparent px-3 text-sm text-content outline-none border-none placeholder:text-content-muted/80 font-semibold focus:ring-0 focus:border-none",
            disabled && "cursor-not-allowed",
            className
          )}
          {...props}
        />

        {/* End Icon Wrapper: logically aligned via flex context */}
        {hasEndIcon && (
          <div 
            data-end-box={endIsButton ? 'button' : undefined}
            className={cn(
              "flex h-full bg-surface-muted/10 border-s transition-all duration-200",
              // 48px with the dividing line and 1px around the button: the button is 44px at least, and its
              // box stays a clear pixel inside the field's frame on every side.
              endIsButton ? "w-12 shrink-0 items-stretch p-px" : "items-center justify-center px-3.5",
              error
                ? "text-danger border-danger/20 bg-[var(--seen-danger-bg)]"
                : "text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand bg-surface-muted/20"
            )}
          >
            {renderIcon(EndIcon)}
          </div>
        )}
      </div>

      {/* Error Message -- id matches the id-error convention so callers can
          wire aria-describedby (passed through via ...props) to a real element. */}
      {error && (
        <span id={id ? `${id}-error` : undefined} className="text-sm font-semibold text-danger px-1 mt-0.5 animate-fadeIn">
          {error}
        </span>
      )}
    </div>
  );
});

IconInput.displayName = 'IconInput';
