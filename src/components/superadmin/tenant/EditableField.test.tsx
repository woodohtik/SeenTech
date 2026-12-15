// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const rpc = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));
vi.mock('../../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../../lib/userFacingError', () => ({
  ownMessageOr: (e: { message?: string; code?: string }, fallback: string) => (e?.code === '22023' ? e.message : fallback),
}));

import EditableField from './EditableField';

afterEach(() => {
  cleanup();
  rpc.mockReset();
});

const show = (over: Partial<React.ComponentProps<typeof EditableField>> = {}) => {
  const onSaved = vi.fn();
  render(<EditableField tenantId="t1" field="phone" label="الجوال" value="0500000001" lockedReason={null} onSaved={onSaved} {...over} />);
  return onSaved;
};
const edit = () => fireEvent.click(screen.getByRole('button', { name: /saas.tenant_page.edit/ }));
const input = () => screen.getByLabelText('الجوال') as HTMLInputElement;

// seen-admin-tenant-page-task.md, phase 3: save, cancel, a validation error, and a locked field.
describe('EditableField', () => {
  it('saves one field through the function, then shows the new value', async () => {
    rpc.mockResolvedValue({ data: { id: 't1', phone: '0500000002' }, error: null });
    const onSaved = show();
    edit();
    fireEvent.change(input(), { target: { value: '0500000002' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.tenant_page.save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 't1', phone: '0500000002' }));
    expect(rpc).toHaveBeenCalledWith('admin_update_tenant_profile', { p_tenant_id: 't1', p_patch: { phone: '0500000002' } });
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('cancel puts the value back and writes nothing', () => {
    show();
    edit();
    fireEvent.change(input(), { target: { value: '0599999999' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.tenant_page.cancel' }));
    expect(screen.getByText('0500000001')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('the database\'s refusal shows under the field, and the field stays open', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '22023', message: 'رقم الجوال غير صحيح' } });
    const onSaved = show();
    edit();
    fireEvent.change(input(), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.tenant_page.save' }));
    const err = await screen.findByText('رقم الجوال غير صحيح');
    expect(input().getAttribute('aria-describedby')).toBe(err.id);
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('nothing changed: closes without a call', () => {
    show();
    edit();
    fireEvent.click(screen.getByRole('button', { name: 'saas.tenant_page.save' }));
    expect(rpc).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('a locked field has no edit button, and says why', () => {
    show({ lockedReason: 'التعديل للسوبر أدمن والدعم الفني' });
    expect(screen.queryByRole('button', { name: /saas.tenant_page.edit/ })).toBeNull();
    const why = screen.getByText('التعديل للسوبر أدمن والدعم الفني');
    expect(screen.getByText('0500000001').closest('[aria-describedby]')?.getAttribute('aria-describedby')).toBe(why.id);
  });
});
