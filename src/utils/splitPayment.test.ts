import { describe, expect, it } from 'vitest';
import { mainMethod, partsToSend, splitParts, wayAndParts } from './splitPayment';

// seen-split-payment-task.md, phase 2 (a): one payment, part cash and part network.
describe('splitParts', () => {
  it('the network is what is left of the amount after the cash', () => {
    expect(splitParts(575, 200)).toEqual({ cash: 200, network: 375 });
    expect(splitParts(150, 50)).toEqual({ cash: 50, network: 100 });
  });

  it('two decimals, and the parts always add up to the amount exactly', () => {
    for (const [amount, cash] of [[100, 33.333], [0.3, 0.1], [575.55, 200.2], [10, 3.335]] as const) {
      const p = splitParts(amount, cash);
      expect(Math.round(p.cash * 100)).toBe(p.cash * 100);
      expect(Math.round(p.network * 100)).toBe(Math.round(p.network * 100));
      expect(Math.round((p.cash + p.network) * 100)).toBe(Math.round(amount * 100));
    }
    expect(splitParts(0.3, 0.1)).toEqual({ cash: 0.1, network: 0.2 });
  });

  it('the cash is held to the amount, and to zero', () => {
    expect(splitParts(150, 400)).toEqual({ cash: 150, network: 0 });
    expect(splitParts(150, -5)).toEqual({ cash: 0, network: 150 });
    expect(splitParts(0, 50)).toEqual({ cash: 0, network: 0 });
  });
});

describe('partsToSend', () => {
  it('both parts when both are above zero', () => {
    expect(partsToSend(575, 200)).toEqual([{ method: 'cash', amount: 200 }, { method: 'network', amount: 375 }]);
  });

  it('a part of zero: one part, an ordinary payment', () => {
    expect(partsToSend(150, 0)).toEqual([{ method: 'network', amount: 150 }]);
    expect(partsToSend(150, 150)).toEqual([{ method: 'cash', amount: 150 }]);
  });

  it('nothing to pay: no part', () => {
    expect(partsToSend(0, 0)).toEqual([]);
  });
});

describe('mainMethod', () => {
  it('the larger part', () => {
    expect(mainMethod([{ method: 'cash', amount: 200 }, { method: 'network', amount: 375 }])).toBe('network');
    expect(mainMethod([{ method: 'cash', amount: 400 }, { method: 'network', amount: 175 }])).toBe('cash');
  });

  it('equal parts: cash', () => {
    expect(mainMethod([{ method: 'network', amount: 50 }, { method: 'cash', amount: 50 }])).toBe('cash');
  });

  it('one part: its own; none: cash', () => {
    expect(mainMethod([{ method: 'network', amount: 10 }])).toBe('network');
    expect(mainMethod([])).toBe('cash');
  });
});

// Phase 3: the till's sale and a quote's deposit send a way and, for «نقدي + شبكة», both parts.
describe('wayAndParts', () => {
  it('a way of its own is sent as it is, without parts', () => {
    expect(wayAndParts('bank_transfer', 100, 0)).toEqual({ method: 'bank_transfer' });
    expect(wayAndParts('partial', 40, 0)).toEqual({ method: 'partial' });
  });
  it('«نقدي + شبكة»: the larger part\'s way and both parts', () => {
    expect(wayAndParts('split', 100, 40)).toEqual({ method: 'network', parts: [{ method: 'cash', amount: 40 }, { method: 'network', amount: 60 }] });
    expect(wayAndParts('split', 100, 50)).toEqual({ method: 'cash', parts: [{ method: 'cash', amount: 50 }, { method: 'network', amount: 50 }] });
  });
  it('«نقدي + شبكة» with a part of zero is one way, without parts', () => {
    expect(wayAndParts('split', 100, 0)).toEqual({ method: 'network' });
    expect(wayAndParts('split', 100, 100)).toEqual({ method: 'cash' });
  });
});
