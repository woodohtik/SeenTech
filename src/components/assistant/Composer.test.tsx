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

import { Composer, type ComposerProps } from './Composer';

afterEach(cleanup);

// seen-assistant-salem-chat-task.md, item 10 and phase 4: a round box, «اكتب رسالة», and
// beside it one round button in Seen's colour -- the mic when the box is empty, send
// once there is text, stop while Salem answers.
const props = (over: Partial<ComposerProps> = {}): ComposerProps => ({
  value: '', onChange: vi.fn(), onSend: vi.fn(), onStop: vi.fn(), isSending: false, inputRef: React.createRef(), ...over,
});

describe('the message box', () => {
  it('empty: the mic, no send', () => {
    render(<Composer {...props()} />);
    expect(screen.getByRole('button', { name: 'ai.voice' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ai.send' })).toBeNull();
    expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'ai.input_placeholder');
  });

  it('with text: send, and it sends', () => {
    const p = props({ value: 'كم بعنا اليوم؟' });
    render(<Composer {...p} />);
    expect(screen.queryByRole('button', { name: 'ai.voice' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.send' }));
    expect(p.onSend).toHaveBeenCalled();
  });

  it('while Salem answers: stop, and it stops', () => {
    const p = props({ value: 'سؤال ثاني', isSending: true });
    render(<Composer {...p} />);
    expect(screen.queryByRole('button', { name: 'ai.send' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.stop' }));
    expect(p.onStop).toHaveBeenCalled();
  });

  it('the chat apps\' sizes (item 1): a 48px box with 24px corners and 16px text, a 48px round button', () => {
    const { container } = render(<Composer {...props({ value: 'x' })} />);
    const box = container.querySelector('[data-composer-box]')!;
    for (const c of ['min-h-12', 'rounded-[24px]']) expect(box.className, c).toContain(c);
    expect(screen.getByRole('textbox').className).toContain('text-[16px]');
    const send = screen.getByRole('button', { name: 'ai.send' });
    for (const c of ['w-12', 'h-12', 'rounded-full']) expect(send.className, c).toContain(c);
    const bar = container.querySelector('footer')!;
    for (const c of ['pt-[6px]', 'px-[6px]']) expect(bar.className, c).toContain(c);
  });

  it('out of messages: typing stops', () => {
    render(<Composer {...props({ limitMessage: 'ai.limit_strip' })} />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'ai.input_placeholder_limit');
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
