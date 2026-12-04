// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import StyleChoices from './StyleChoices';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-measurement-templates-task.md, phase 5: an order line's or a
// customer's chosen options, shown wherever they are shown.
afterEach(cleanup);

describe('StyleChoices', () => {
  it('each chosen option with its group and name', () => {
    render(<StyleChoices values={{ collarType: 'classic', closureType: 'snaps', length: 140 }} styleRows={[]} />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['measurements.style_group.collarType: measurements.style.collarType.classic', 'measurements.style_group.closureType: measurements.style.closureType.snaps']);
  });
  it('nothing chosen: nothing drawn', () => {
    const { container } = render(<StyleChoices values={{}} styleRows={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
