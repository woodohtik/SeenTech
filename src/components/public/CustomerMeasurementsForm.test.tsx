// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, test, expect, vi, afterEach, beforeAll } from 'vitest';
import i18n, { fullReady as ready } from '../../i18n/config';
import CustomerMeasurementsForm from './CustomerMeasurementsForm';

// «يعمل بنظام سين» reads the public branding route once (seen-home-order-login-polish-task.md, phase 5; its own
// test is Branding.test.tsx): kept out of here, so the calls counted below are the form's own.
const { branding } = vi.hoisted(() => ({ branding: vi.fn(async () => ({ companyName: 'سين', websiteUrl: 'https://seentech.io' })) }));
vi.mock('../../lib/publicBranding', () => ({ readPublicBranding: branding }));

// react-i18next needs an initialized i18next instance before any `t()` call
// resolves a real string instead of the raw key -- see src/i18n/createI18n.ts's
// own comment ("Callers must await `ready` before their first render").
beforeAll(async () => {
  await ready;
});

// No `globals: true` in vitest.config.ts, so @testing-library/react's
// auto-cleanup never registers -- see VoiceMicButton.test.tsx/AdminBlogEditor.test.tsx
// for the same pattern.
afterEach(() => {
  cleanup();
});

const GET_RESPONSE = {
  customer_name: 'أحمد',
  shop_name: 'محل الاختبار',
  shop_logo_url: null,
  measurement_unit: 'cm',
  measurements: { chest: 52 },
};

// Code review finding (Important #1): after a successful save, the success
// message replaced the Save button but nothing reset `saved` -- so an edit
// made right after saving had no way to be saved again, while the page kept
// showing "saved successfully".
test('editing a value after a successful save brings the Save button back instead of still claiming "saved"', async () => {
  const fetchMock = vi.spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true, json: async () => GET_RESPONSE } as any) // initial GET
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) } as any); // POST on save

  render(<CustomerMeasurementsForm token="test-token" />);

  const saveButton = await screen.findByText('حفظ المقاسات');
  fireEvent.click(saveButton);

  await waitFor(() => expect(screen.getByText('تم حفظ مقاساتك بنجاح.')).toBeInTheDocument());
  expect(screen.queryByText('حفظ المقاسات')).toBeNull();

  // Edit a value via VisualMeasurements (a real option button, not a mock).
  fireEvent.click(screen.getByRole('button', { name: 'تفضيلات الرقبة' })); // the thobe to press (seen-thobe-tap-style-prefs-task.md, phase 5)
  fireEvent.click(screen.getByText('حبة'));

  expect(screen.queryByText('تم حفظ مقاساتك بنجاح.')).toBeNull();
  expect(screen.getByText('حفظ المقاسات')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2); // no extra network call just from editing
});

// seen-readiness-fixes-task.md P4 (OPERATIONS-16 / SECURITY-10): an expired
// link says so, instead of "not found".
test('an expired link tells the customer to ask the shop for a new one', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 410, json: async () => ({}) } as any);
  render(<CustomerMeasurementsForm token="old-token" />);
  expect(await screen.findByText('انتهت صلاحية هذا الرابط. اطلب من المحل رابطاً جديداً.')).toBeInTheDocument();
});

// The customer switched language after typing: the link asked the server
// again and put back what was saved, losing what was typed
// (seen-founder-todo-2026-12-01.md, «صلّح رابط المقاسات»).
test('switching the language keeps what the customer chose, with no second request', async () => {
  const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => GET_RESPONSE } as any);
  try {
    render(<CustomerMeasurementsForm token="lang-token" />);
    await screen.findByText('حفظ المقاسات');
    fireEvent.click(screen.getByRole('button', { name: 'تفضيلات الرقبة' })); // the thobe to press (seen-thobe-tap-style-prefs-task.md, phase 5)
  fireEvent.click(screen.getByText('حبة'));
    expect(screen.getByRole('button', { name: 'حبة' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    await waitFor(() => expect(screen.queryByText('حفظ المقاسات')).toBeNull());
    expect(screen.getByRole('button', { name: 'One-button' }).getAttribute('aria-pressed')).toBe('true');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
    fetchMock.mockRestore();
    await i18n.changeLanguage('ar');
  }
});

// seen-measure-guard-task.md, phase 3: the same rules on the customer's own link, said to the customer. An unusual
// number asks once before it is sent («تأكد من المقاسات»); «صحيحة، أرسل» sends it as it is, and a fix sends the fix.
describe('an unusual measurement on the link', () => {
  const chest = () => document.getElementById('mdata-chest') as HTMLInputElement;
  const posted = (fetchMock: ReturnType<typeof vi.spyOn>) => fetchMock.mock.calls.filter((call: unknown[]) => (call[1] as RequestInit | undefined)?.method === 'POST');
  async function typeChest(text: string) {
    await screen.findByText('حفظ المقاسات');
    fireEvent.focus(chest());
    fireEvent.change(chest(), { target: { value: text } });
    fireEvent.blur(chest());
  }

  test('is marked in its field and asked about in the customer\'s words before it is sent', async () => {
    const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => GET_RESPONSE } as any);
    render(<CustomerMeasurementsForm token="guard-token" />);
    await typeChest('445');
    expect(chest().getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(document.querySelector('[data-guard-mark="chest"]')!);
    expect(screen.getByText('تأكد من هذا المقاس')).toBeInTheDocument();
    fireEvent.click(screen.getByText('حفظ المقاسات'));
    expect(screen.getByText('تأكد من المقاسات')).toBeInTheDocument();
    expect(posted(fetchMock)).toHaveLength(0);
    fireEvent.click(screen.getByText('صحيحة، أرسل'));
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1));
  });

  test('fixed from the window, the fix is what is sent', async () => {
    const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => GET_RESPONSE } as any);
    render(<CustomerMeasurementsForm token="guard-fix-token" />);
    // 520 cm: a lost decimal point, 52 offered.
    await typeChest('520');
    fireEvent.click(screen.getByText('حفظ المقاسات'));
    fireEvent.click(document.querySelector('[data-guard-row="chest"] [data-guard-fix="chest"]')!);
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String((posted(fetchMock)[0][1] as RequestInit).body)).measurements.chest).toBe(52);
  });

  test('a usual number is sent with no window', async () => {
    const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => GET_RESPONSE } as any);
    render(<CustomerMeasurementsForm token="guard-usual-token" />);
    await typeChest('54');
    fireEvent.click(screen.getByText('حفظ المقاسات'));
    expect(screen.queryByText('تأكد من المقاسات')).toBeNull();
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1));
  });
});
