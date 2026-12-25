// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import GuideFrame from './GuideFrame';

// Golden 40 (phone) caught the card over the tab bar: it was first drawn with no bars measured, then glided up.
// Every `top` the card is given is recorded, from the first paint on.
const BAR = { top: 779, height: 65 };
const TARGET = { top: 100, height: 50 };
const tops: number[] = [];
const desc = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'top')!;
const rect = Element.prototype.getBoundingClientRect;
const rects = Element.prototype.getClientRects;

beforeEach(() => {
  Object.assign(window, { innerWidth: 390, innerHeight: 844 });
  Object.defineProperty(CSSStyleDeclaration.prototype, 'top', {
    configurable: true,
    get() { return desc.get!.call(this); },
    set(v: string) { if (/px$/.test(String(v))) tops.push(parseFloat(v)); desc.set!.call(this, v); },
  });
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const box = this.hasAttribute('data-mobile-tabbar') ? { ...BAR, left: 0, width: 390 }
      : this.hasAttribute('data-target') ? { ...TARGET, left: 20, width: 350 } : { top: 0, left: 0, width: 0, height: 0 };
    return { ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top, toJSON: () => box } as DOMRect;
  };
  Element.prototype.getClientRects = function (this: Element) {
    return (this.hasAttribute('data-mobile-tabbar') || this.hasAttribute('data-target') ? [{}] : []) as unknown as DOMRectList;
  };
  tops.length = 0;
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  Object.defineProperty(CSSStyleDeclaration.prototype, 'top', desc);
  Element.prototype.getBoundingClientRect = rect;
  Element.prototype.getClientRects = rects;
});

describe('GuideFrame on a phone', () => {
  it('draws the card above the tab bar from the first paint, never over it', () => {
    const bar = document.createElement('nav');
    bar.setAttribute('data-mobile-tabbar', '');
    const target = document.createElement('button');
    target.setAttribute('data-target', '');
    document.body.append(bar, target);

    render(<GuideFrame target="[data-target]" stepKey="new_order" reduced={false}><div data-card>card</div></GuideFrame>);

    // The frame's own tops (target - 6) are recorded too; the card's are the ones near the bottom.
    const cardTops = tops.filter((t) => t > TARGET.top + TARGET.height);
    expect(cardTops.length).toBeGreaterThan(0);
    // 150 is the card's height before it is measured (jsdom has no layout); 12 the gap.
    for (const t of cardTops) expect(t + 150, `a top of ${t} reaches the tab bar`).toBeLessThanOrEqual(BAR.top - 12);
  });
});
