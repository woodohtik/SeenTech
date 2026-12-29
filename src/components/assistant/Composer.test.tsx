// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
// jsdom has no speech recognition: a stand-in for the voice button the app uses.
vi.mock('../ui/VoiceMicButton', () => ({
  VoiceMicButton: ({ ariaLabel, className }: { ariaLabel?: string; className?: string }) => <button type="button" aria-label={ariaLabel} className={className}>mic</button>,
}));

vi.mock('../../hooks/useSpeechRecognition', () => ({ isSpeechRecognitionSupported: () => true }));

import { Composer, SALEM_EMOJI, type ComposerProps } from './Composer';

afterEach(cleanup);

const props = (over: Partial<ComposerProps> = {}): ComposerProps => ({
  value: '', onChange: vi.fn(), onSend: vi.fn(), onStop: vi.fn(), isSending: false, inputRef: React.createRef(), ...over,
});
const names = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-composer-row] button')).map((b) => b.getAttribute('aria-label'));

// seen-salem-employee-task.md, phase 2: the box like the founder's picture, from the left: «+» in a
// circle, the box with the sticker at its end, the camera in a circle, the green mic.
describe('the message box (phase 2)', () => {
  it('from the left: plus, the box with the sticker, the camera, the mic -- the same order in Arabic and English', () => {
    const { container } = render(<Composer {...props({ canSheet: true, canPhoto: true })} />);
    const row = container.querySelector('[data-composer-row]')!;
    expect(row).toHaveAttribute('dir', 'ltr');
    expect(names(container)).toEqual(['ai.attach', 'ai.emoji', 'ai.camera', 'ai.voice']);
  });

  it('no text in the box, and it has its name', () => {
    render(<Composer {...props()} />);
    const box = screen.getByRole('textbox', { name: 'ai.input_label' });
    expect(box).not.toHaveAttribute('placeholder');
    expect(box).toHaveAttribute('dir', 'rtl');
  });

  it('English: the text runs left to right, the buttons stay where they are', () => {
    const { container } = render(<Composer {...props({ canPhoto: true, textDir: 'ltr' })} />);
    expect(screen.getByRole('textbox')).toHaveAttribute('dir', 'ltr');
    expect(names(container)).toEqual(['ai.attach', 'ai.emoji', 'ai.camera', 'ai.voice']);
  });

  it('typing: the camera goes and the mic becomes send', () => {
    const p = props({ value: 'كم بعنا اليوم؟', canPhoto: true });
    const { container } = render(<Composer {...p} />);
    expect(names(container)).toEqual(['ai.attach', 'ai.emoji', 'ai.send']);
    fireEvent.click(screen.getByRole('button', { name: 'ai.send' }));
    expect(p.onSend).toHaveBeenCalled();
  });

  it('the mic, send and stop are green (#1DAA61), round, 48px', () => {
    const { rerender } = render(<Composer {...props()} />);
    const mic = screen.getByRole('button', { name: 'ai.voice' });
    for (const c of ['w-12', 'h-12', 'rounded-full', 'bg-[var(--sc-mic)]']) expect(mic.className, c).toContain(c);
    rerender(<Composer {...props({ isSending: true })} />);
    expect(screen.getByRole('button', { name: 'ai.stop' }).className).toContain('bg-[var(--sc-mic)]');
  });

  it('nobody to add items: no plus and no camera', () => {
    const { container } = render(<Composer {...props()} />);
    expect(names(container)).toEqual(['ai.emoji', 'ai.voice']);
  });

  it('plus: «ملف إكسل» and «صورة»; the sheet only for someone who may import', () => {
    const onAttach = vi.fn();
    const { unmount } = render(<Composer {...props({ canSheet: true, canPhoto: true, onAttach })} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.attach' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['ai.attach_sheet', 'ai.attach_photo']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.attach_sheet' }));
    expect(onAttach).toHaveBeenCalledWith('sheet');
    unmount();
    render(<Composer {...props({ canPhoto: true, onAttach })} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.attach' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['ai.attach_photo']);
  });

  it('the camera opens the camera', () => {
    const onAttach = vi.fn();
    render(<Composer {...props({ canPhoto: true, onAttach })} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.camera' }));
    expect(onAttach).toHaveBeenCalledWith('camera');
  });

  it('the sticker: 8 emoji, and one goes into the box', () => {
    const p = props({ value: 'تمام ' });
    render(<Composer {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.emoji' }));
    const panel = screen.getByRole('group', { name: 'ai.emoji' });
    const keys = panel.querySelectorAll('button');
    expect(Array.from(keys).map((k) => k.textContent)).toEqual(SALEM_EMOJI);
    expect(SALEM_EMOJI).toHaveLength(8);
    fireEvent.click(keys[0]);
    expect(p.onChange).toHaveBeenCalledWith('تمام 👍');
  });

  it('while Salem answers: stop, and it stops', () => {
    const p = props({ value: 'سؤال ثاني', isSending: true });
    render(<Composer {...p} />);
    expect(screen.queryByRole('button', { name: 'ai.send' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.stop' }));
    expect(p.onStop).toHaveBeenCalled();
  });

  it('the chat apps\' sizes: a 48px box with 24px corners and 16px text', () => {
    const { container } = render(<Composer {...props({ value: 'x' })} />);
    const box = container.querySelector('[data-composer-box]')!;
    for (const c of ['min-h-12', 'rounded-[24px]']) expect(box.className, c).toContain(c);
    expect(screen.getByRole('textbox').className).toContain('text-[16px]');
    const bar = container.querySelector('footer')!;
    for (const c of ['pt-[6px]', 'px-[6px]']) expect(bar.className, c).toContain(c);
  });

  it('out of messages: typing stops, and nothing to attach', () => {
    const { container } = render(<Composer {...props({ limitMessage: 'ai.limit_strip', canPhoto: true, canSheet: true })} />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(names(container)).not.toContain('ai.attach');
    expect(names(container)).not.toContain('ai.camera');
  });
});

// seen-salem-chat-round2-task.md, item 11: the box grows with the text up to five lines, then scrolls.
describe('the box\'s height', () => {
  const sized = (scrollHeight: number) => {
    const ref = React.createRef<HTMLTextAreaElement>();
    const spy = vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
    const css = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ lineHeight: '22px' } as CSSStyleDeclaration);
    render(<Composer {...props({ value: 'سطر', inputRef: ref })} />);
    spy.mockRestore(); css.mockRestore();
    return ref.current!.style.height;
  };
  it('three lines: as tall as its text', () => { expect(sized(66)).toBe('66px'); });
  it('eight lines: five, then it scrolls', () => { expect(sized(176)).toBe('110px'); });
});
