// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, ت11: «إضافة منتج» opened on a large image area, with the name below it and
// the price far down. The name and the price come first now; the image is a small square beside the name.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
import ProductImageUploader from './ProductImageUploader';

afterEach(cleanup);

it('the name, then the price, then the rest of the form', () => {
  const src = readFileSync('src/components/Inventory/ProductFormFields.tsx', 'utf8');
  const at = (s: string) => { const i = src.indexOf(s); expect(i, s).toBeGreaterThan(-1); return i; };
  expect(at('"inventory.item_name"')).toBeLessThan(at('"inventory.selling_price_label"'));
  expect(at('"inventory.selling_price_label"')).toBeLessThan(at('t("inventory.unit")'));
  expect(at('"inventory.selling_price_label"')).toBeLessThan(at('"inventory.specs_ready_made"'));
  expect(src).toMatch(/<ProductImageUploader\s+compact/);
  expect(at('<ProductImageUploader')).toBeGreaterThan(at('{/* Name, category'));
});

it('the compact image box is a small square, with no long hints', () => {
  const { container } = render(<ProductImageUploader compact tenantId="t1" onUploadComplete={() => {}} />);
  const box = container.querySelector('[data-image-drop]')!;
  expect(box.className).toMatch(/\bsize-28\b/);
  expect(box.className).not.toMatch(/min-h-\[160px\]/);
  expect(container.textContent).not.toContain('inventory.drag_drop_image');
  expect(container.textContent).not.toContain('inventory.supported_formats');
});
