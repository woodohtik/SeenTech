// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import OfferDialog from './OfferDialog';

afterEach(cleanup);

// seen-promotional-offers-task.md, phase 9 (staging): the window opened at the
// screen's top corner -- it is centred like the app's other windows, and a
// sheet from the bottom on a phone.
describe('OfferDialog', () => {
  it('is centred on the screen', () => {
    render(<OfferDialog initial={null} branches={[]} garmentTypes={[]} categories={[]} busy={false} error={null} onClose={() => {}} onSave={() => {}} />);
    const overlay = screen.getByRole('dialog').parentElement!;
    expect(overlay.className).toContain('justify-center');
    expect(overlay.className).toContain('main-640:items-center');
  });
});
