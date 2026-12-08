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
import { VoiceMicButton } from './VoiceMicButton';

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
