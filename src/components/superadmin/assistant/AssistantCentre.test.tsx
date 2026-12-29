// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { Analytics } from './analyticsData';

// seen-assistant-admin-task.md, phase 2: the centre's tabs -- the link opens its tab, a click and the arrows move
// between them, the settings tab reads nothing it doesn't need, voice says it hasn't started, and the shops tab
// keeps its changes until «حفظ».
const DATA: Analytics = {
  today: '2026-12-29', measured_from: '2026-12-20',
  rows: [
    { day: '2026-12-28', tenant_id: 't1', tenant_name: 'محل الأمل', kind: 'chat', channel: 'app', provider: 'gemini', model: 'gemini-3.5-flash-lite',
      calls: 10, failed_calls: 1, unpriced_calls: 0, input_tokens: 40000, cached_tokens: 10000, audio_tokens: 0, output_tokens: 3000,
      reasoning_tokens: 0, audio_seconds: 0, cost_usd: 0.02 },
  ],
  messages: [{ day: '2026-12-28', tenant_id: 't1', count: 9 }],
  latency: { n: 9, first_p50: 1200, first_p95: 2500, total_p50: 3100, total_p95: 6000 },
  feedback: { up: 3, down: 1 },
  tools: [{ name: 'getSalesSummary', calls: 4, denied: 0 }],
  drafts: { offered: 2, saved: 1, cancelled: 0 },
  shops: [{ id: 't1', name: 'محل الأمل', is_test: false, assistant_enabled: true, daily_limit: null, opted_in: true }],
  prices: [{ id: 'p1', provider: 'gemini', model: 'gemini-3.5-flash-lite', effective_from: '2026-07-20', input_usd: 0.3, cached_usd: 0.03, audio_usd: 0.3, output_usd: 2.5, source: null, used: true }],
  monthly: [{ month: '2026-12-01', provider: 'gemini', cost_usd: 0.02, unpriced_calls: 0, bill_usd: null }],
  last30: { messages: 9, chat_cost_usd: 0.02, voice_cost_usd: 0, voice_calls: 0, audio_seconds: 0 },
  month: { start: '2026-12-01', days: 31, completed_days: 28, cost_completed_usd: 0.02, cost_today_usd: 0, unpriced_calls: 0 },
  settings: { usd_to_sar: 3.75, daily_message_limit: 50, active_provider: 'gemini', active_model: 'gemini-3.5-flash-lite' },
};

const query = vi.fn();
const saveTenantFields = vi.fn(async (..._a: unknown[]) => ({}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name ? `${k}:${o.name}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('./analyticsData', () => ({
  useAssistantAnalytics: (...a: unknown[]) => query(...a),
  useRefreshAnalytics: () => async () => {},
  riyadhToday: () => '2026-12-29',
  addPrice: vi.fn(), saveBill: vi.fn(), saveRate: vi.fn(),
}));
vi.mock('../tenant/tenantPageData', () => ({ saveTenantFields: (...a: unknown[]) => saveTenantFields(...a) }));
vi.mock('./SettingsTab', () => ({ default: () => <p>the settings</p> }));
vi.mock('./UnansweredTab', () => ({ default: () => <p>the unanswered</p> }));
vi.mock('./unansweredData', () => ({ useUnanswered: () => ({ data: { new_count: 2, topics: [] } }) }));
vi.mock('../../SaaSAssistantFeedback', () => ({ default: () => <p>the ratings</p> }));
vi.mock('./DailyChart', () => ({ default: () => <p>the chart</p> }));
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../ui/SmartSelect', () => ({
  SmartSelect: ({ label, value, onChange, options }: { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}));

import AssistantCentre, { centreTabFrom } from './AssistantCentre';

let where = '';
function Where() { where = useLocation().search; return null; }
const open = (url = '/admin/assistant-settings') => {
  query.mockReturnValue({ data: DATA, isLoading: false, isError: false, refetch: vi.fn() });
  return render(<MemoryRouter initialEntries={[url]}><AssistantCentre /><Where /></MemoryRouter>);
};
const tab = (key: string) => screen.getByRole('tab', { name: `saas.assistant_centre.tabs.${key}` });
const panel = () => screen.getByRole('tabpanel');

afterEach(() => { cleanup(); query.mockReset(); saveTenantFields.mockClear(); });

describe('the assistant centre', () => {
  it('an unknown or missing tab is the overview', () => {
    expect(centreTabFrom(null)).toBe('overview');
    expect(centreTabFrom('nope')).toBe('overview');
    expect(centreTabFrom('shops')).toBe('shops');
  });

  it('opens on the overview, with seven tabs and one selected', () => {
    open();
    expect(screen.getAllByRole('tab')).toHaveLength(7);
    expect(tab('overview').getAttribute('aria-selected')).toBe('true');
    expect(panel().getAttribute('data-assistant-tab')).toBe('overview');
    expect(screen.getByText('saas.assistant_centre.overview.cost')).toBeTruthy();
  });

  it('the link opens its tab, and a click changes the link', () => {
    open('/admin/assistant-settings?tab=cost');
    expect(panel().getAttribute('data-assistant-tab')).toBe('cost');
    expect(screen.getByText('saas.assistant_centre.cost.where')).toBeTruthy();
    fireEvent.click(tab('quality'));
    expect(where).toBe('?tab=quality');
    expect(screen.getByText('the ratings')).toBeTruthy();
    fireEvent.click(tab('overview'));
    expect(where).toBe('');
  });

  it('in Arabic, the left arrow is the next tab, and End the last', () => {
    open();
    fireEvent.keyDown(tab('overview'), { key: 'ArrowLeft' });
    expect(panel().getAttribute('data-assistant-tab')).toBe('cost');
    fireEvent.keyDown(tab('cost'), { key: 'End' });
    expect(panel().getAttribute('data-assistant-tab')).toBe('settings');
    expect(document.activeElement).toBe(tab('settings'));
  });

  it('the settings tab reads no numbers, and has no Excel button', () => {
    open('/admin/assistant-settings?tab=settings');
    expect(screen.getByText('the settings')).toBeTruthy();
    expect(query.mock.calls[0][3]).toBe(false);
    expect(screen.queryByRole('button', { name: /saas.assistant_centre.export/ })).toBeNull();
  });

  it('«ما رد عليها» (phase 4): after the quality, its new topics counted on the tab; no period, no numbers, no Excel', () => {
    open('/admin/assistant-settings?tab=unanswered');
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((x) => x.id)).toEqual(['overview', 'cost', 'voice', 'quality', 'unanswered', 'shops', 'settings'].map((x) => `assistant-tab-${x}`));
    expect(tabs[4].textContent).toBe('saas.assistant_centre.tabs.unanswered2');
    expect(screen.getByText('the unanswered')).toBeTruthy();
    expect(query.mock.calls[0][3]).toBe(false);
    expect(screen.queryByRole('button', { name: /saas.assistant_centre.export/ })).toBeNull();
    expect(screen.queryByLabelText('saas.assistant_centre.period.label')).toBeNull();
  });

  it('voice says it has not started, when there is none', () => {
    open('/admin/assistant-settings?tab=voice');
    expect(screen.getByText('saas.assistant_centre.voice.not_started')).toBeTruthy();
  });

  it('the numbers could not be read: says so, with a retry', () => {
    const refetch = vi.fn();
    query.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    render(<MemoryRouter><AssistantCentre /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('shops: a change waits for «حفظ», «تراجع» drops it, and «حفظ» saves each shop once', async () => {
    open('/admin/assistant-settings?tab=shops');
    const salem = screen.getByRole('switch', { name: 'saas.assistant_centre.shops.salem_aria:محل الأمل' });
    fireEvent.click(salem);
    expect(saveTenantFields).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.shops.undo' }));
    expect((salem as HTMLInputElement).checked).toBe(true);
    fireEvent.click(salem);
    const limit = screen.getByLabelText('saas.assistant_centre.shops.limit_aria:محل الأمل');
    fireEvent.change(limit, { target: { value: '20' } });
    fireEvent.blur(limit);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.shops.save' })); });
    await waitFor(() => expect(saveTenantFields).toHaveBeenCalledTimes(1));
    expect(saveTenantFields).toHaveBeenCalledWith('t1', { assistant_enabled: false, assistant_daily_limit: 20 });
    expect(screen.queryByRole('button', { name: 'saas.assistant_centre.shops.save' })).toBeNull();
  });
});

void React;
