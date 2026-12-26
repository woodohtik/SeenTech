// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import DynamicOrderItemFields from './DynamicOrderItemFields';
import type { FieldSchema } from '../../../types/expansion';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
// The select's list (headlessui) watches its button's size when it closes; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

// seen-clothing-direction-task.md, phase 1: a women's piece's own fields (نوع القطعة، نوع العباية ...) carry their
// labels' names, so a screen reader -- and the golden path that orders an abaya and a dress -- finds each one.
const field = (field_key: string, label_ar: string, field_type: string, options?: string[], show_for_garments?: string[]) =>
  ({ field_key, label_ar, field_type, options, show_for_garments }) as unknown as FieldSchema;

const FIELDS = [
  field('garment_type', 'نوع القطعة', 'select', ['عباية', 'فستان سهرة']),
  field('abaya_style', 'نوع العباية', 'select', ['رأس', 'كتف'], ['عباية']),
  field('lining', 'بطانة', 'bool'),
  field('length_note', 'ملاحظة الطول', 'text'),
];

function renderWith(attributes: Record<string, unknown>, garmentType = '', setValue: (name: string, value: unknown) => void = () => {}) {
  const item = { attributes, garmentType };
  const watch = (name: string) => name === 'items.0' ? item : name === 'items.0.garmentType' ? garmentType
    : (attributes as Record<string, unknown>)[name.split('.').pop()!];
  render(<DynamicOrderItemFields index={0} fields={FIELDS} watch={watch} setValue={setValue} />);
}

describe('a piece\'s own fields', () => {
  afterEach(cleanup);
  it('each field is a group named by its label', () => {
    renderWith({});
    expect(screen.getByRole('group', { name: 'نوع القطعة' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'بطانة' })).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'ملاحظة الطول' })).getByRole('textbox', { name: 'ملاحظة الطول' })).toBeTruthy();
    // An abaya's own field waits for the abaya.
    expect(screen.queryByRole('group', { name: 'نوع العباية' })).toBeNull();
  });

  it('an abaya shows its own field', () => {
    renderWith({ garment_type: 'عباية' });
    expect(screen.getByRole('group', { name: 'نوع العباية' })).toBeTruthy();
  });

  // The save needs the piece's name (create_tailoring_order: «نوع القطعة مطلوب»): the type chosen here is its name
  // when it has none, or when its name was the type chosen before -- a name the person typed stays.
  it('the type chosen names the piece', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const calls: Array<[string, unknown]> = [];
    renderWith({}, '', (name, value) => calls.push([name, value]));
    fireEvent.click(within(screen.getByRole('group', { name: 'نوع القطعة' })).getByRole('button'));
    fireEvent.click(await screen.findByRole('option', { name: 'عباية' }));
    expect(calls).toContainEqual(['items.0.attributes.garment_type', 'عباية']);
    expect(calls).toContainEqual(['items.0.garmentType', 'عباية']);
  });

  it('a name the person typed stays', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const calls: Array<[string, unknown]> = [];
    renderWith({ garment_type: 'عباية' }, 'عباية سوداء للعيد', (name, value) => calls.push([name, value]));
    fireEvent.click(within(screen.getByRole('group', { name: 'نوع القطعة' })).getByRole('button'));
    fireEvent.click(await screen.findByRole('option', { name: 'فستان سهرة' }));
    expect(calls).toContainEqual(['items.0.attributes.garment_type', 'فستان سهرة']);
    expect(calls.some(([name]) => name === 'items.0.garmentType')).toBe(false);
  });
});
