// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { User } from 'lucide-react';

// seen-home-order-login-polish-task.md, phase 3: the voice button at a field's end (the tailor's name, the
// customer's name) sat in the end box's padding with an icon's 20px on it and its own padding drawn out by a
// negative margin -- over the field's frame. It is the end box now.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, fallback?: string) => fallback ?? k }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../hooks/useSpeechRecognition', () => ({
  useSpeechRecognition: () => ({ isSupported: true, isListening: false, transcript: '', error: null, start: vi.fn(), stop: vi.fn() }),
}));

import { IconInput } from './IconInput';
import { PasswordInput } from './PasswordInput';
import { VoiceMicButton } from './VoiceMicButton';
import { fireEvent } from '@testing-library/react';

afterEach(cleanup);

describe('a field with the voice button at its end', () => {
  it('the button is the end box: its whole size, no padding around it, nothing drawn out past the frame', () => {
    render(<IconInput label="الاسم الكامل" startIcon={User} endIcon={<VoiceMicButton onResult={() => {}} />} />);
    const mic = screen.getByRole('button', { name: 'إدخال صوتي' });
    expect(mic.className).toContain('size-full');
    expect(mic.className).not.toContain('-m-[13px]');
    expect(mic.className).not.toContain('p-[13px]');
    // Not an icon's 20px: that was put on the button itself.
    expect(mic.className).not.toContain('w-5');
    expect(mic.className).not.toContain('h-5');
    const box = mic.parentElement!;
    expect(box.getAttribute('data-end-box')).toBe('button');
    expect(box.className).toContain('w-12');
    expect(box.className).toContain('items-stretch');
    // One pixel around the button, so its box is clear of the frame; not the 14px a plain icon gets.
    expect(box.className).toContain('p-px');
    expect(box.className).not.toContain('px-3.5');
    // The line between the box and the typed text stays.
    expect(box.className).toContain('border-s');
    // The frame cuts whatever would pass it.
    expect(box.parentElement!.className).toContain('overflow-hidden');
    // It keeps its drawn size on a touch screen (44px by the field's height), not the 48px every button gets.
    expect(mic.hasAttribute('data-touch-ok')).toBe(true);
    expect(mic.querySelector('svg')).toBeTruthy();
  });

  it('a plain icon at the end stays as it was: in the padded box, at an icon\'s size', () => {
    render(<IconInput label="الاسم" endIcon={User} />);
    const icon = document.querySelector('svg')!;
    expect(icon.getAttribute('class')).toContain('w-5');
    const box = icon.parentElement!;
    expect(box.className).toContain('px-3.5');
    expect(box.hasAttribute('data-end-box')).toBe(false);
  });

  it('another button at the end (the password\'s eye) is not changed', () => {
    render(<IconInput label="كلمة المرور" endIcon={<button type="button" aria-label="إظهار" className="eye" />} />);
    const eye = screen.getByRole('button', { name: 'إظهار' });
    expect(eye.className).toContain('eye');
    expect(eye.parentElement!.className).toContain('px-3.5');
  });

  it('outside a field the voice button keeps its round press area', () => {
    render(<VoiceMicButton onResult={() => {}} />);
    const mic = screen.getByRole('button', { name: 'إدخال صوتي' });
    expect(mic.className).toContain('p-[13px]');
    expect(mic.className).toContain('rounded-full');
    expect(mic.hasAttribute('data-in-field')).toBe(false);
  });
});

// seen-auth-page-polish-task.md: the sign-in and sign-up fields get their own look (appearance="auth"); every
// other field in the system keeps its own.
describe('the sign-in look (appearance="auth")', () => {
  const box = (input: HTMLElement) => input.parentElement!;

  it('is 48px with a 4px ring and a lift when focused, its label and icon in Seen\'s colour', () => {
    render(<IconInput appearance="auth" label="البريد الإلكتروني" startIcon={User} />);
    const input = screen.getByLabelText('البريد الإلكتروني');
    const cls = box(input).className;
    expect(cls).toContain('h-12');
    expect(cls).toContain('rounded-2xl');
    expect(cls).toContain('focus-within:ring-4');
    expect(cls).toContain('focus-within:-translate-y-px');
    expect(cls).not.toContain('h-[var(--size-button-height,42px)]');
    expect(screen.getByText('البريد الإلكتروني').className).toContain('group-focus-within/field:text-brand');
    // One frame: the box's ring, not the page's own focus shadow inside it too.
    expect(input.className).toContain('focus-visible:shadow-none');
    expect(input.className).toContain('focus:border-transparent!');
  });

  it('the default is as it was: the system\'s field height, a 2px ring, no lift', () => {
    render(<IconInput label="الاسم" startIcon={User} />);
    const cls = box(screen.getByLabelText('الاسم')).className;
    expect(cls).toContain('h-[var(--size-button-height,42px)]');
    expect(cls).toContain('focus-within:ring-2');
    expect(cls).not.toContain('h-12');
    expect(cls).not.toContain('-translate-y-px');
    expect(screen.getByText('الاسم').className).not.toContain('group-focus-within/field:text-brand');
  });

  it('a right value shows a tick, hidden from screen readers; none before', () => {
    const { rerender } = render(<IconInput appearance="auth" label="الجوال" valid={false} />);
    expect(document.querySelector('[data-valid-mark]')!.getAttribute('data-on')).toBe('false');
    rerender(<IconInput appearance="auth" label="الجوال" valid />);
    const tick = document.querySelector('[data-valid-mark]')!;
    expect(tick.getAttribute('data-on')).toBe('true');
    expect(tick.getAttribute('aria-hidden')).toBe('true');
    // Not on the default look, whatever is passed.
    cleanup();
    render(<IconInput label="الجوال" valid />);
    expect(document.querySelector('[data-valid-mark]')).toBeNull();
  });

  it('a new shakeKey shakes the box once more; 0 does not', () => {
    const { rerender } = render(<IconInput appearance="auth" label="الجوال" shakeKey={0} />);
    expect(box(screen.getByLabelText('الجوال')).className).not.toContain('seen-shake');
    rerender(<IconInput appearance="auth" label="الجوال" shakeKey={1} error="خطأ" />);
    expect(box(screen.getByLabelText('الجوال')).className).toContain('seen-shake');
    // Drawn again, so the animation runs again.
    expect(box(screen.getByLabelText('الجوال')).getAttribute('data-shake')).toBe('1');
  });

  it('the password field takes the same look, and its eye turns when pressed', () => {
    render(<PasswordInput appearance="auth" label="كلمة المرور" />);
    expect(box(screen.getByLabelText('كلمة المرور')).className).toContain('h-12');
    const eye = screen.getByRole('button', { name: 'common.show_password' });
    expect(eye.className).not.toContain('[&>svg]:rotate-180');
    fireEvent.click(eye);
    expect(screen.getByRole('button', { name: 'common.hide_password' }).className).toContain('[&>svg]:rotate-180');
  });
});

// seen-order-speed-number-fields-task.md, phase 3: a number in the same frame is a NumberField.
describe('IconInput with a number', () => {
  it('a NumberField inside the frame: text, decimal keyboard, empty for 0 with «0.00», ٧٥ is 75', () => {
    const set = vi.fn();
    render(<IconInput id="amt" label="المبلغ" number={{ kind: 'money', value: 0, onValueChange: set }} />);
    const box = screen.getByLabelText('المبلغ') as HTMLInputElement;
    expect(box.type).toBe('text');
    expect(box.inputMode).toBe('decimal');
    expect(box.value).toBe('');
    expect(box.placeholder).toBe('0.00');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '٧٥' } });
    expect(set).toHaveBeenLastCalledWith(75);
  });
});
