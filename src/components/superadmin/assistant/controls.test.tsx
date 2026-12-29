// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// seen-assistant-admin-task.md, phase 3: the switches and budget card, the change log's words, and the test's numbers.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}));
afterEach(cleanup);

const { default: ControlsCard, controlsFrom, DEFAULT_CONTROLS } = await import('./ControlsCard');
const { describeChange } = await import('./ChangesCard');
const { default: TestStats } = await import('./TestStats');
const t = (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k);

describe('the switches and the budget', () => {
  it('what the server sends fills them; anything missing keeps its default', () => {
    expect(controlsFrom({ toolAddItem: false, monthlyBudgetSar: 60 } as never)).toEqual({ ...DEFAULT_CONTROLS, toolAddItem: false, monthlyBudgetSar: 60 });
    expect(controlsFrom({ activeProvider: 'gemini' } as never)).toEqual(DEFAULT_CONTROLS);
    expect(controlsFrom(null)).toEqual(DEFAULT_CONTROLS);
  });

  it('a switch turned off is a change waiting for «حفظ», named for a screen reader', () => {
    const onChange = vi.fn();
    render(<ControlsCard value={DEFAULT_CONTROLS} onChange={onChange} models={['gemini-3.5-flash-lite']} />);
    const add = screen.getByRole('switch', { name: 'saas.assistant_centre.controls.add_item' });
    expect(add).toBeChecked();
    fireEvent.click(add);
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_CONTROLS, toolAddItem: false });
    expect(screen.getByRole('switch', { name: 'saas.assistant_centre.controls.voice' })).not.toBeChecked();
  });
});

describe('the change log, in words', () => {
  it('a key says only that it changed; the instructions too', () => {
    expect(describeChange({ field: 'api_key:gemini', old_value: null, new_value: null }, t)).toBe('saas.assistant_centre.changes.key_changed {"provider":"gemini"}');
    expect(describeChange({ field: 'system_prompt', old_value: null, new_value: null }, t)).toBe('saas.assistant_centre.changes.prompt_changed');
  });
  it('a number from and to; a switch on or off; no budget is «empty»', () => {
    expect(describeChange({ field: 'daily_message_limit', old_value: '100', new_value: '200' }, t)).toContain('"from":"100","to":"200"');
    expect(describeChange({ field: 'tool_add_item', old_value: 'true', new_value: 'false' }, t))
      .toContain('"from":"saas.assistant_centre.changes.on","to":"saas.assistant_centre.changes.off"');
    expect(describeChange({ field: 'monthly_budget_sar', old_value: null, new_value: '60' }, t)).toContain('"from":"saas.assistant_centre.changes.empty"');
    expect(describeChange({ field: 'budget_action', old_value: 'alert', new_value: 'stop' }, t)).toContain('"to":"saas.assistant_centre.controls.budget_stop"');
  });
});

describe("the test's numbers", () => {
  it('tokens, halalas at the rate, and seconds', () => {
    render(<TestStats s={{ inputTokens: 5400, cachedTokens: 3600, outputTokens: 260, ms: 1840, costUsd: 0.002378 }} rate={3.75} />);
    expect(screen.getByText(/test\.tokens/).textContent).toContain('"input":"5,400"');
    expect(screen.getByText(/test\.cost /).textContent).toContain('"v":"0.892"');
    expect(screen.getByText(/test\.time/).textContent).toContain('"v":"1.8"');
  });
  it('a model with no price: unknown, not 0', () => {
    render(<TestStats s={{ inputTokens: 10, cachedTokens: 0, outputTokens: 5, ms: 300, costUsd: null }} rate={3.75} />);
    expect(screen.getByText('saas.assistant_centre.test.cost_unknown')).toBeTruthy();
  });
});
