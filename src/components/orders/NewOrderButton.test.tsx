// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// seen-order-speed-number-fields-task.md, phase 1 (b): the pointer resting on «إنشاء طلب جديد»,
// or the focus reaching it, reads the page's customers before it opens.
const warm = vi.fn();
vi.mock('./customerPickList', () => ({ warmPickList: (id: string) => warm(id) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
import { NewOrderButton } from './NewOrderButton';

afterEach(() => { cleanup(); warm.mockClear(); });
const button = () => screen.getByRole('button', { name: 'orders.create_new_order' });

describe('«إنشاء طلب جديد»', () => {
  it('the pointer on it reads the list ahead', () => {
    render(<NewOrderButton tenantId="T1" onClick={() => undefined} />);
    fireEvent.pointerEnter(button());
    expect(warm).toHaveBeenCalledWith('T1');
  });

  it('the focus on it (Tab) too', () => {
    render(<NewOrderButton tenantId="T1" onClick={() => undefined} />);
    fireEvent.focus(button());
    expect(warm).toHaveBeenCalledWith('T1');
  });

  it('still opens the page', () => {
    const open = vi.fn();
    render(<NewOrderButton tenantId="T1" onClick={open} />);
    fireEvent.click(button());
    expect(open).toHaveBeenCalled();
  });
});
