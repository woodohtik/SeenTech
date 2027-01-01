import React from 'react';
import { cn } from '../../lib/utils';

/** The pieces of a state screen's panel (seen-state-screens-task.md): the product's own colours, light and dark. */
const TONE = {
  bad: 'bg-[var(--seen-danger-bg)] text-danger', ok: 'bg-[var(--seen-success-bg)] text-success',
  wait: 'bg-[var(--seen-warning-bg)] text-warning', off: 'bg-surface-muted text-content',
};
export const StatePill = ({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) => (
  <span className={cn('inline-flex items-center gap-2 self-start rounded-full py-1 pe-4 ps-3.5 text-base font-semibold', TONE[tone])}><i className="seen-state-dot" aria-hidden="true" /><span>{children}</span></span>
);
export const StateTitle = ({ children }: { children: React.ReactNode }) => <h1 className="seen-state-title">{children}</h1>;
export const StateText = ({ children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => <p className="m-0 text-content-muted [overflow-wrap:anywhere]" {...props}>{children}</p>;
export const StateActions = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col gap-2.5">{children}</div>;

const BTN = 'seen-state-btn flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg px-4 py-1 text-center font-semibold no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand';
const MAIN = `${BTN} min-h-[60px] border-0 bg-brand text-xl text-white hover:bg-brand/90`;
export const SECOND = `${BTN} min-h-[52px] border border-[#82888F] bg-surface text-lg text-content hover:bg-surface-muted`;
/** One `main` on a screen: what it asks for. */
export const StateButton = ({ main, children, ...props }: { main?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" data-main-action={main || undefined} className={main ? MAIN : SECOND} {...props}>{children}</button>
);

/** Something is going on, and its end is not known. */
export const StateBar = () => <div className="seen-state-bar" aria-hidden="true"><i /></div>;
