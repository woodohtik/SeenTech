import i18n from 'i18next';
import React from 'react';
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * The toast cards, without the motion library (seen-performance-first-open-
 * login-task.md Phase 2.4): ToastProvider sits on the startup path, and motion
 * (~41KB gzip) had to download before the first screen could draw because of
 * it. ToastMotionStack (loaded lazily) wraps these same cards in the same
 * enter / exit / layout animation as before; ToastStaticStack shows them at
 * once while it loads, or if it cannot load.
 */
export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  description?: string;
  /** An error's code for support (seen-friendly-errors-everywhere-task.md). */
  code?: string;
  /** The error's own text: only for the platform team (super admin). */
  details?: string;
  /** A form's own error (round 4 T1): it goes when the next save succeeds. */
  form?: boolean;
}

export interface ToastStackProps {
  toasts: Toast[];
  onClose: (id: string) => void;
  dir: 'rtl' | 'ltr';
}

// P4 (UX-09): end-4/end-6 follow the reading direction; a phone of 320px fits.
// At the top (seen-full-live-audit-2026-12-02-task.md, T4): at the bottom the
// message covered the save button of the setup screen and of the order form,
// and every form keeps its buttons at the bottom. In the middle: the two top
// corners hold the pages' own buttons (add, export, close).
// At the bottom again, lifted (seen-full-live-test-2026-12-13-task.md, ت6): at the top, in the middle, it still
// covered «تصدير Excel» in the header of «الطلبات». 80px up clears the forms' save bars (about 61px), and the
// middle keeps it off their buttons at the sides.
export const TOAST_STACK_CLASS = 'fixed bottom-20 inset-x-0 px-4 z-[9999] flex flex-col items-center gap-3 pointer-events-none';

const icons = {
  success: <CheckCircle2 className="text-success" size={20} />,
  error: <AlertCircle className="text-danger" size={20} />,
  info: <Info className="text-info" size={20} />,
  warning: <AlertTriangle className="text-warning" size={20} />,
};

const bgColors = {
  success: 'bg-success/10 border-success/20',
  error: 'bg-danger/10 border-danger/20',
  info: 'bg-info/10 border-info/20',
  warning: 'bg-warning/10 border-warning/20',
};

export function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  return (
    <div
      // P4 (UX-09): read out by screen readers -- an error at once, the rest politely.
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      className={cn(
        "pointer-events-auto flex gap-4 w-[calc(100vw-2rem)] sm:w-auto sm:min-w-[320px] max-w-[420px] p-4 rounded-2xl border shadow-xl bg-surface",
        bgColors[toast.type]
      )}
    >
      <div className="mt-0.5">{icons[toast.type]}</div>
      <div className="flex-1">
        <h4 className="text-sm font-black text-content">{toast.message}</h4>
        {toast.description && (
          <p className="mt-1 text-sm font-bold text-content-muted leading-relaxed">
            {toast.description}
          </p>
        )}
        {toast.code && (
          <p className="mt-1 text-sm font-medium text-content-muted">{i18n.t('errors.user.code', { code: toast.code })}</p>
        )}
        {toast.details && (
          <details className="mt-2 text-sm text-content-muted">
            <summary className="cursor-pointer font-bold">{i18n.t('errors.user.technical_details')}</summary>
            <p className="mt-1 break-all font-mono" dir="ltr">{toast.details}</p>
          </details>
        )}
      </div>
      <button
        onClick={onClose}
        aria-label={i18n.t('common.close')}
        className="h-fit min-w-8 min-h-8 flex items-center justify-center text-content-muted hover:text-content transition-colors rounded-lg hover:bg-black/5"
      >
        <X size={16} />
      </button>
    </div>
  );
}

export function ToastStaticStack({ toasts, onClose, dir }: ToastStackProps) {
  return (
    <div className={TOAST_STACK_CLASS} dir={dir}>
      {toasts.map((toast) => (
        <div key={toast.id} className="seen-enter-zoom">
          <ToastCard toast={toast} onClose={() => onClose(toast.id)} />
        </div>
      ))}
    </div>
  );
}
