// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../i18n/locales/ar.json';
import { CustomerStyleCards } from './CustomerStyleCards';

// seen-measurement-templates-task.md, phase 5: the customer's chosen collar,
// cuff, pocket ... -- the new groups too, each with its drawing and name.
beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
afterEach(cleanup);

test('a card for each style group (not the four of the preferences row), its choice by name', () => {
  render(<CustomerStyleCards measurements={{ collarType: 'classic', collarTip: 'round', jabzorShape: 'pointed' }} styleRows={[]} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(9);
  expect(screen.getByText(ar.measurements.style.collarType.classic)).toBeTruthy();
  expect(screen.getByText(ar.measurements.style_group.collarTip)).toBeTruthy();
  expect(screen.getAllByText(ar.measurements.style.jabzorShape.pointed).length).toBeGreaterThan(0);
  expect(screen.getAllByText(ar.orders.not_specified)).toHaveLength(6);
});
