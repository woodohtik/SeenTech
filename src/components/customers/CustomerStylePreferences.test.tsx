// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../i18n/locales/ar.json';
import { CustomerStylePreferences } from './CustomerStylePreferences';

// seen-merchant-trial-test-2026-11-26.md, phase 2 item 3: the profile said
// "round neck, normal sleeve, no pocket" from the old fields, against what
// was saved. It reads the saved style fields now.
beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
afterEach(cleanup);

test('shows the saved cutting, padding and closure', () => {
  render(<CustomerStylePreferences measurements={{ cuttingType: 'saudi', collarPadding: 'hard', closureType: 'buttons', closureVisibility: 'visible' }} />);
  expect(screen.getByText(ar.measurements.style.cuttingType.saudi)).toBeTruthy();
  expect(screen.getByText(ar.measurements.style.collarPadding.hard)).toBeTruthy();
  expect(screen.getByText(ar.measurements.style.closureType.buttons)).toBeTruthy();
});

test('nothing saved reads "not specified", never an invented default', () => {
  render(<CustomerStylePreferences measurements={{}} />);
  expect(screen.getAllByText(ar.orders.not_specified)).toHaveLength(4);
});

// seen-measurement-templates-task.md, phase 5: the new «طقطق» and the shop's own options by name.
test('snaps by its name, an old value by itself', () => {
  render(<CustomerStylePreferences measurements={{ closureType: 'snaps', cuttingType: 'oldcut' }} />);
  expect(screen.getByText(ar.measurements.style.closureType.snaps)).toBeTruthy();
  expect(screen.getByText('oldcut')).toBeTruthy();
});
