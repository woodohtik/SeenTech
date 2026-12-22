import { describe, expect, it } from 'vitest';
import { FIRST_ORDER_STEPS, currentStep, isOptional, stepNumber, type GuideForm } from './firstOrderSteps';

// seen-first-order-guide-task.md, question 4: eight steps, each passed when it is really done; a step done
// before is passed by itself; «التالي» only on the optional ones (4 when measurements are not required, 7).
const blank: GuideForm = {
  customer: false, garment: false, fabric: false, measures: true, measured: false, measuresRequired: false,
  measuresMissing: 0, price: false, date: false, saved: false,
};
const at = (form: Partial<GuideForm>, reached = 1) => FIRST_ORDER_STEPS[currentStep({ ...blank, ...form }, reached)]?.key;

describe('the first order guide: its steps', () => {
  it('eight, in the order of the page, «طلب جديد» first and «حفظ الطلب» last', () => {
    expect(FIRST_ORDER_STEPS.map((s) => s.key)).toEqual(['new_order', 'customer', 'piece', 'measure', 'price', 'when', 'money', 'save']);
    expect(FIRST_ORDER_STEPS[0].target).toBe('[data-tool="new_order"]');
    expect(FIRST_ORDER_STEPS.find((s) => s.key === 'save')?.target).toBe('[data-order-save]');
  });

  it('a blank order: the customer; chosen: the piece; its type alone is not enough', () => {
    expect(at({})).toBe('customer');
    expect(at({ customer: true })).toBe('piece');
    expect(at({ customer: true, garment: true })).toBe('piece');
    expect(at({ customer: true, garment: true, fabric: true })).toBe('measure');
  });

  it('measurements not required: one written passes it, or «التالي» (the step reached beyond it)', () => {
    const done = { customer: true, garment: true, fabric: true };
    expect(isOptional('measure', { ...blank, measuresRequired: false })).toBe(true);
    expect(at({ ...done, measured: true })).toBe('price');
    expect(at(done, 4)).toBe('price');
  });

  it('measurements required: not optional, and passed only with none of the required left', () => {
    const done = { customer: true, garment: true, fabric: true, measuresRequired: true };
    expect(isOptional('measure', { ...blank, measuresRequired: true })).toBe(false);
    expect(at({ ...done, measured: true, measuresMissing: 2 }, 6)).toBe('measure');
    expect(at({ ...done, measured: true, measuresMissing: 0 })).toBe('price');
  });

  it('a returning customer with measurements and the piece filled: straight to the price', () => {
    expect(at({ customer: true, garment: true, fabric: true, measured: true })).toBe('price');
  });

  it('the payment is optional: it waits for «التالي», then «حفظ الطلب»', () => {
    const filled = { customer: true, garment: true, fabric: true, measured: true, price: true, date: true };
    expect(isOptional('money', blank)).toBe(true);
    expect(at(filled)).toBe('money');
    expect(at(filled, 7)).toBe('save');
  });

  it('a field emptied after (the save with something missing): back to the first step not done', () => {
    expect(at({ garment: true, fabric: true, measured: true, price: true, date: true }, 8)).toBe('customer');
    expect(at({ customer: true, garment: true, fabric: true, measured: true, date: true }, 8)).toBe('price');
  });

  it('a shop without measurements: no step 4, and seven steps in all', () => {
    expect(at({ measures: false, customer: true, garment: true, fabric: true })).toBe('price');
    expect(stepNumber('price', false)).toEqual({ n: 4, total: 7 });
    expect(stepNumber('price', true)).toEqual({ n: 5, total: 8 });
    expect(stepNumber('new_order', true)).toEqual({ n: 1, total: 8 });
  });

  it('saved: no step left', () => {
    expect(currentStep({ ...blank, saved: true }, 1)).toBe(-1);
  });
});
