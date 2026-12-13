// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-permissions-audit-2026-12-10-task.md, phase 3: a variant's buttons
// follow the keys the database asks for (inventory_variants: insert
// inventory.create, update inventory.edit, delete inventory.delete). A button
// the server would refuse is not shown.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: any) => (typeof d === 'string' ? d : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn(), error: vi.fn() }) }));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => false) }) }));
vi.mock('./VariantAttributeBuilder', () => ({ default: () => null }));
vi.mock('./VariantImagePicker', () => ({ VariantImagePicker: () => null }));
vi.mock('./BarcodeField', () => ({ BarcodeField: () => null }));
vi.mock('../../services/variantService', () => ({
  listVariants: vi.fn(async () => [{ id: 'v1', sku: 'S-1', name: 'أحمر', options: { اللون: 'أحمر' }, stockByBranch: {} }]),
  createVariant: vi.fn(), updateVariant: vi.fn(), deleteVariant: vi.fn(),
}));

import ProductVariantsSection from './ProductVariantsSection';

afterEach(cleanup);

function show(can: { create: boolean; edit: boolean; delete: boolean }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ProductVariantsSection tenantId="t1" itemId="i1" branches={[]} baseSku="S" basePrice={10} can={can} />
    </QueryClientProvider>,
  );
}

describe('ProductVariantsSection: the buttons follow the permissions', () => {
  it('with all three: add, edit and delete', async () => {
    show({ create: true, edit: true, delete: true });
    await waitFor(() => expect(screen.getByText('S-1', { exact: false })).toBeTruthy());
    expect(screen.getByText('إضافة سمة جديدة')).toBeTruthy();
    expect(screen.getByLabelText('تعديل')).toBeTruthy();
    expect(screen.getByLabelText('حذف')).toBeTruthy();
  });

  it('a branch manager (create and edit, no delete): no delete', async () => {
    show({ create: true, edit: true, delete: false });
    await waitFor(() => expect(screen.getByText('S-1', { exact: false })).toBeTruthy());
    expect(screen.getByLabelText('تعديل')).toBeTruthy();
    expect(screen.queryByLabelText('حذف')).toBeNull();
  });

  it('edit only: no add, no delete', async () => {
    show({ create: false, edit: true, delete: false });
    await waitFor(() => expect(screen.getByText('S-1', { exact: false })).toBeTruthy());
    expect(screen.queryByText('إضافة سمة جديدة')).toBeNull();
    expect(screen.getByLabelText('تعديل')).toBeTruthy();
    expect(screen.queryByLabelText('حذف')).toBeNull();
  });

  it('none of them: the variants are listed, with no button', async () => {
    show({ create: false, edit: false, delete: false });
    await waitFor(() => expect(screen.getByText('S-1', { exact: false })).toBeTruthy());
    expect(screen.queryByText('إضافة سمة جديدة')).toBeNull();
    expect(screen.queryByLabelText('تعديل')).toBeNull();
    expect(screen.queryByLabelText('حذف')).toBeNull();
  });
});
