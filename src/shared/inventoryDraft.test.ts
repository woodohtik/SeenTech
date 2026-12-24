import { describe, expect, it } from 'vitest';
import { DRAFT_DEFAULTS, draftNeedsRollContent, missingDraftFields, normalizeDraft } from './inventoryDraft';
import { needsRollContent } from '../utils/itemUnits';

// seen-salem-actions-inventory-task.md, founder question 3: what Salem must ask for before a draft.
describe('missingDraftFields', () => {
  it('the name, the kind and the selling price are required', () => {
    expect(missingDraftFields({})).toEqual(['name', 'kind', 'pricePerUnit']);
    expect(missingDraftFields({ name: 'ثوب', kind: 'product' })).toEqual(['pricePerUnit']);
    expect(missingDraftFields({ name: 'ثوب', kind: 'product', pricePerUnit: 0 })).toEqual(['pricePerUnit']);
    expect(missingDraftFields({ name: '  ', kind: 'product', pricePerUnit: 120 })).toEqual(['name']);
    expect(missingDraftFields({ name: 'ثوب', kind: 'product', pricePerUnit: 120 })).toEqual([]);
  });
  it('a fabric by the roll needs what a roll holds; by the metre it does not', () => {
    expect(missingDraftFields({ name: 'ياباني', kind: 'fabric', pricePerUnit: 45 })).toEqual(['rollContent']);
    expect(missingDraftFields({ name: 'ياباني', kind: 'fabric', pricePerUnit: 45, rollContent: 30 })).toEqual([]);
    expect(missingDraftFields({ name: 'ياباني', kind: 'fabric', pricePerUnit: 45, unit: 'meter' })).toEqual([]);
    expect(missingDraftFields({ name: 'زر', kind: 'product', pricePerUnit: 1, unit: 'roll' })).toEqual([]);
  });
  it('the same rule as the add screen (needsRollContent) for a fabric', () => {
    for (const unit of ['roll', 'bolt', 'meter', 'yard', 'piece']) {
      expect(draftNeedsRollContent('fabric', unit)).toBe(needsRollContent({ category: 'fabric', unit }));
    }
  });
});

describe('normalizeDraft', () => {
  it('the add screen\'s defaults for what was not said', () => {
    expect(DRAFT_DEFAULTS).toEqual({ taxType: 'exclusive', minThreshold: 0 });
    expect(normalizeDraft({ name: ' ياباني أبيض ', kind: 'fabric', pricePerUnit: 45, rollContent: 30 })).toEqual({
      name: 'ياباني أبيض', kind: 'fabric', pricePerUnit: 45, unit: 'roll', rollContent: 30, contentUnit: 'yard', taxType: 'exclusive', minThreshold: 0,
    });
    expect(normalizeDraft({ name: 'ثوب', kind: 'product', pricePerUnit: 120 })).toMatchObject({ unit: 'piece', taxType: 'exclusive', minThreshold: 0 });
  });
  it('only what was said, nothing invented (no empty sku, barcode or supplier)', () => {
    const d = normalizeDraft({ name: 'ثوب', kind: 'product', pricePerUnit: 120, sku: '', barcode: ' ', openingQuantity: 0 });
    expect(d).not.toHaveProperty('sku');
    expect(d).not.toHaveProperty('barcode');
    expect(d).not.toHaveProperty('openingQuantity');
  });
});
