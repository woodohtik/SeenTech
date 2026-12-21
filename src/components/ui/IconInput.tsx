import React, { forwardRef } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { NumberField, type NumberKind } from './NumberField';

export interface IconInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string;
  error?: string;
  startIcon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  endIcon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  containerClassName?: string;
  wrapperClassName?: string;
  /**
   * 'auth': the sign-in and sign-up pages' look (seen-auth-page-polish-task.md) -- 48px, a 4px ring and a 1px
   * lift when focused, the label and the icon in Seen's colour. Every other field keeps 'default'.
   */
  appearance?: 'default' | 'auth';
  /** The sign-in look only: a right value shows a green tick at the field's end. */
  valid?: boolean;
  /** The sign-in look only: each new number shakes the field once (a wrong value, sent). 0: no shake. */
  shakeKey?: number;
  /**
   * A number in the same frame (seen-order-speed-number-fields-task.md, phase 3): the field is a
   * NumberField (its text kept as typed, Arabic digits, empty for 0); `value`/`onChange` are not used.
   */
  number?: { kind: NumberKind; value: number | null | undefined; onValueChange: (value: number | null) => void; min?: number; max?: number; keepZero?: boolean };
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
  appearance = 'default',
  valid,
  shakeKey = 0,
  number,
  ...props
}, ref) => {
  const auth = appearance === 'auth';
  // A new shakeKey runs the shake again on the same box -- never a new box: the field would lose its focus.
  const boxRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const box = boxRef.current;
    if (!auth || !shakeKey || !box) return;
    box.classList.remove('seen-shake');
    void box.offsetWidth;
    box.classList.add('seen-shake');
  }, [auth, shakeKey]);
  // A label is linked to its field even when the caller gave no id.
  const autoId = React.useId();
  const id = idProp ?? (label ? autoId : undefined);
  // With no label of its own and none pointing at it, the placeholder names
  // the field for screen readers (ux-ui-audit B2) -- an explicit aria-label wins.
  const fallbackName = !label && !idProp && !props['aria-label'] && !props['aria-labelledby'] && typeof props.placeholder === 'string'
    ? props.placeholder
    : undefined;
  // The control's own attributes, the same for a text and a number (aria-invalid/aria-describedby default
  // from `error`+`id` so callers don't need to wire them by hand; an explicit value in ...props still wins).
  const shared = {
    ref, id, disabled, required,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error && id ? `${id}-error` : undefined,
    'aria-label': fallbackName,
    className: cn(
      "flex-1 h-full min-w-0 bg-transparent px-3 text-sm text-content outline-none border-none placeholder:text-content-muted/80 font-semibold focus:ring-0 focus:border-none",
      // The sign-in look: the box draws the focus ring; the page's own ones (its shadow, and index.css's
      // `.border-none:focus` border) would be a second frame inside it.
      auth && "focus-visible:shadow-none hover:border-transparent! focus:border-transparent!",
      disabled && "cursor-not-allowed",
      className,
    ),
  };
  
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
    <div className={cn("w-full text-start flex flex-col gap-1.5", auth && "group/field", containerClassName)}>
      {label && (
        <label 
          htmlFor={id} 
          className={cn(
            "block text-sm font-black uppercase px-1 transition-colors select-none",
            disabled ? "text-content-muted/80" : "text-content-muted hover:text-content",
            auth && !error && "group-focus-within/field:text-brand",
            error ? "text-danger" : ""
          )}
        >
          {label}{required && <span className="text-danger">*</span>}
        </label>
      )}

      <div 
        ref={boxRef}
        data-shake={auth && shakeKey ? String(shakeKey) : undefined}
        className={cn(
          "group flex items-center w-full bg-surface border overflow-hidden transition-all duration-200",
          auth
            ? "seen-lift h-12 rounded-2xl border-[1.5px] focus-within:-translate-y-px focus-within:shadow-[0_6px_16px_color-mix(in_srgb,var(--brand)_8%,transparent)]"
            : "h-[var(--size-button-height,42px)] min-h-[40px] rounded-xl",
          disabled && "opacity-50 cursor-not-allowed bg-surface-muted/30",
          error
            ? cn("border-danger", auth ? "ring-4 ring-danger/10 focus-within:ring-4" : "ring-2 ring-danger/10 focus-within:ring-2", "focus-within:ring-danger/20 focus-within:border-danger")
            : cn("border-border focus-within:border-brand hover:border-content-muted", auth ? "focus-within:ring-4 focus-within:ring-brand/12" : "focus-within:ring-2 focus-within:ring-brand/20"),
          auth && shakeKey > 0 && "seen-shake",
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
                : cn("text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand bg-surface-muted/20", auth && "w-12 px-0 border-e-[1.5px] group-focus-within:bg-brand/10")
            )}
          >
            {renderIcon(StartIcon)}
          </div>
        )}

        {/* Input area: a number is a NumberField (seen-order-speed-number-fields-task.md, phase 3). */}
        {number ? (
          <NumberField {...shared} {...(props as Omit<typeof props, 'value' | 'onChange' | 'defaultValue' | 'min' | 'max' | 'inputMode'>)}
            kind={number.kind} value={number.value} onValueChange={number.onValueChange}
            min={number.min} max={number.max} keepZero={number.keepZero} />
        ) : (
          <input type={type} {...shared} {...props} />
        )}

        {/* The sign-in look's tick: a right value, at the field's end (hidden from screen readers -- the field says so). */}
        {auth && (
          <span data-valid-mark="" data-on={valid ? 'true' : 'false'} aria-hidden="true"
            className={cn("flex w-10 shrink-0 items-center justify-center text-success transition-all duration-200 motion-reduce:transition-none",
              valid ? "opacity-100 scale-100" : "opacity-0 scale-50")}>
            <Check className="w-[18px] h-[18px]" strokeWidth={3} />
          </span>
        )}

        {/* End Icon Wrapper: logically aligned via flex context */}
        {hasEndIcon && (
          <div 
            data-end-box={endIsButton ? 'button' : undefined}
            className={cn(
              "flex h-full bg-surface-muted/10 border-s transition-all duration-200",
              // 48px with the dividing line and 1px around the button: the button is 44px at least, and its
              // box stays a clear pixel inside the field's frame on every side.
              endIsButton ? "w-12 shrink-0 items-stretch p-px" : "items-center justify-center px-3.5",
              // The sign-in look: a 48px box that keeps its width beside the tick (the text field gives way).
              auth && !endIsButton && "w-12 shrink-0 px-0",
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
