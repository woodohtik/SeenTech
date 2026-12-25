// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
let can = true;
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's-1', tenantId: 't-1', role: 'owner' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => can && p === 'orders.create' }) }));

import FirstOrderGuideMenuItem from './FirstOrderGuideMenuItem';
import { readGuideState, writeGuideState } from './guideState';
import { setShowcaseShop } from '../../lib/showcaseShop';

function Where() { return <span data-testid="where">{useLocation().pathname}</span>; }
const show = (variant: 'menu' | 'sheet', onDone = vi.fn()) => render(
  <MemoryRouter initialEntries={['/orders']}>
    <FirstOrderGuideMenuItem variant={variant} onDone={onDone} />
    <Routes><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
);

describe('«دليل أول طلب» in the help menu (seen-first-order-guide-task.md, question 9)', () => {
  afterEach(() => { cleanup(); localStorage.clear(); can = true; });

  it('starts the guide from step 1 (even after a skip) and opens «الوصول السريع»', () => {
    writeGuideState('t-1', 's-1', { step: 5, status: 'skipped' });
    const onDone = vi.fn();
    show('menu', onDone);
    fireEvent.click(screen.getByRole('button', { name: /guide.first_order.menu/ }));
    expect(readGuideState('t-1', 's-1')).toEqual({ step: 0, status: 'running', forced: true });
    expect(screen.getByTestId('where').textContent).toBe('/start');
    expect(onDone).toHaveBeenCalled();
  });

  it('«محل عرض» (seen-showcase-shop-task.md): not offered', () => {
    setShowcaseShop(true);
    try {
      show('menu');
      expect(screen.queryByRole('button', { name: /guide.first_order.menu/ })).toBeNull();
    } finally {
      setShowcaseShop(false);
    }
  });

  it('the phone\'s «المزيد» has it too', () => {
    show('sheet');
    fireEvent.click(screen.getByRole('button', { name: /guide.first_order.menu/ }));
    expect(screen.getByTestId('where').textContent).toBe('/start');
  });

  it('in the account menu and in «المزيد», after «إعادة تشغيل الجولة»', () => {
    const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    expect(read('UserPreferencesMenu.tsx')).toMatch(/<FirstOrderGuideMenuItem variant="menu" onDone=\{\(\) => setIsOpen\(false\)\} \/>/);
    expect(read('mobile/MoreSheet.tsx')).toMatch(/restart_tour'\)\}\n\s*<\/SheetItem>\n\s*<FirstOrderGuideMenuItem variant="sheet" onDone=\{onClose\} \/>/);
  });

  it('someone who cannot make an order: not there', () => {
    can = false;
    show('menu');
    expect(screen.queryByRole('button', { name: /guide.first_order.menu/ })).toBeNull();
  });
});
