// @vitest-environment jsdom
import React, { useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { fitsStage, useFittingPlan } from './useFittingPlan';

// seen-piece-measure-fit-screen-task.md: an arrangement is counted to fit, then looked at once drawn --
// a long name can make a line taller than the count allowed. What does not fit is never left on screen.
afterEach(cleanup);

const box = (el: HTMLElement, r: { left: number; top: number; width: number; height: number }, scroll?: { w?: number; h?: number }) => {
  el.getBoundingClientRect = () => ({ ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top, toJSON: () => r }) as DOMRect;
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: r.width });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: r.height });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scroll?.w ?? r.width });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: scroll?.h ?? r.height });
};
const stageWith = (html: string) => {
  const stage = document.createElement('div');
  stage.innerHTML = html;
  document.body.appendChild(stage);
  return stage;
};

describe('fitsStage', () => {
  it('everything inside: fits', () => {
    const stage = stageWith('<div data-fit-item></div><label data-fit-beside></label>');
    box(stage, { left: 0, top: 0, width: 400, height: 300 });
    box(stage.children[0] as HTMLElement, { left: 0, top: 0, width: 200, height: 52 });
    box(stage.children[1] as HTMLElement, { left: 0, top: 0, width: 90, height: 20 });
    expect(fitsStage(stage)).toBe(true);
  });

  it('the stage holds more than it shows: does not fit', () => {
    const stage = stageWith('');
    box(stage, { left: 0, top: 0, width: 400, height: 300 }, { h: 320 });
    expect(fitsStage(stage)).toBe(false);
  });

  it('a measurement under the stage\'s bottom, or wider than its own box: does not fit', () => {
    const stage = stageWith('<div data-fit-item></div>');
    box(stage, { left: 0, top: 0, width: 400, height: 300 });
    box(stage.children[0] as HTMLElement, { left: 0, top: 260, width: 200, height: 52 });
    expect(fitsStage(stage)).toBe(false);
    box(stage.children[0] as HTMLElement, { left: 0, top: 0, width: 200, height: 52 }, { w: 230 });
    expect(fitsStage(stage)).toBe(false);
  });

  it('a name squeezed under 72px beside its field: does not fit', () => {
    const stage = stageWith('<label data-fit-beside></label>');
    box(stage, { left: 0, top: 0, width: 400, height: 300 });
    box(stage.children[0] as HTMLElement, { left: 0, top: 0, width: 60, height: 40 });
    expect(fitsStage(stage)).toBe(false);
  });

  it('a stage that is not laid out (its tab is closed) is left as it is', () => {
    const stage = stageWith('<div data-fit-item></div>');
    box(stage, { left: 0, top: 0, width: 0, height: 0 }, { h: 500 });
    expect(fitsStage(stage)).toBe(true);
  });
});

describe('useFittingPlan', () => {
  // The stage is 100px high; a plan is drawn as a box of its own height.
  function Probe({ plans, name }: { plans: number[]; name: string }) {
    const stage = useRef<HTMLDivElement>(null);
    const { plan } = useFittingPlan(plans, name, stage);
    return (
      <div ref={(el) => {
        (stage as React.MutableRefObject<HTMLDivElement | null>).current = el;
        if (el) box(el, { left: 0, top: 0, width: 200, height: 100 }, { h: plan ?? 0 });
      }} data-testid="stage" data-plan={plan} />
    );
  }
  const plan = () => screen.getByTestId('stage').getAttribute('data-plan');

  it('the first plan that fits once drawn is the one kept', () => {
    render(<Probe plans={[180, 140, 90, 40]} name="a" />);
    expect(plan()).toBe('90');
  });

  it('the first plan fits: it stays', () => {
    render(<Probe plans={[80, 40]} name="a" />);
    expect(plan()).toBe('80');
  });

  it('none fits: the last one is kept (the fewest at a time)', () => {
    render(<Probe plans={[300, 200, 150]} name="a" />);
    expect(plan()).toBe('150');
  });

  // seen-order-measure-inline-task.md: at 360x640 sixteen measurements opened nine at a time, and pressing «10 إلى 16»
  // (longer names, on two lines) turned them into six at a time under the finger. Every page is looked at first.
  it('a plan whose second page does not fit is not kept for the first', () => {
    // The stage is 100px high; a plan's pages are drawn by their own heights.
    const plans = [[90, 130], [80, 70, 60]];
    const seen: string[] = [];
    function Pages() {
      const stage = useRef<HTMLDivElement>(null);
      const { plan, look } = useFittingPlan(plans, 'a', stage, (p) => p.length);
      const at = look ?? 0;
      seen.push(`${plans.indexOf(plan!)}:${at}`);
      return (
        <div ref={(el) => {
          (stage as React.MutableRefObject<HTMLDivElement | null>).current = el;
          if (el) box(el, { left: 0, top: 0, width: 200, height: 100 }, { h: plan?.[at] ?? 0 });
        }} data-testid="stage" data-plan={plans.indexOf(plan!)} data-page={at} />
      );
    }
    render(<Pages />);
    expect(screen.getByTestId('stage').getAttribute('data-plan'), 'the second plan, from the start').toBe('1');
    expect(screen.getByTestId('stage').getAttribute('data-page'), 'on its first page').toBe('0');
    expect(seen, 'the first plan was dropped at its second page').toContain('0:1');
  });

  // A phone's keyboard opening changes the room: the field being typed in is on the page shown, and stays there.
  it('a new room while a field is typed in: no other page is drawn, the field keeps the focus', () => {
    const plans = [[90, 90], [60, 60, 60]];
    const drawn: number[] = [];
    function Pages({ name, turned }: { name: string; turned: number }) {
      const stage = useRef<HTMLDivElement>(null);
      const { plan, look } = useFittingPlan(plans, name, stage, (p) => p.length);
      const at = look ?? turned;
      drawn.push(at);
      return (
        <div ref={(el) => {
          (stage as React.MutableRefObject<HTMLDivElement | null>).current = el;
          if (el) box(el, { left: 0, top: 0, width: 200, height: 100 }, { h: plan?.[at] ?? 0 });
        }}><input key={at} aria-label={`page ${at}`} /></div>
      );
    }
    const { rerender } = render(<Pages name="a" turned={1} />);
    const input = screen.getByLabelText('page 1');
    input.focus();
    drawn.length = 0;
    rerender(<Pages name="b" turned={1} />);
    expect(new Set(drawn)).toEqual(new Set([1]));
    expect(document.activeElement).toBe(input);
  });

  it('a new room or view starts from the best plan again', () => {
    const { rerender } = render(<Probe plans={[180, 90]} name="a" />);
    expect(plan()).toBe('90');
    rerender(<Probe plans={[70, 40]} name="b" />);
    expect(plan()).toBe('70');
  });
});
