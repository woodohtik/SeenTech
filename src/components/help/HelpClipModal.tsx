/**
 * The big clip (seen-help-clips-task.md, phase 1): «⤢ تكبير» opens it at 760px; on a phone the same
 * clip comes up from below, the full width («▶ شاهد الشرح», or a long press). The app's window
 * (ui/DialogFrame): the focus goes in and comes back, Esc closes it, and so does a tap outside --
 * it holds nothing to lose.
 */
import React, { useId } from 'react';
import { cn } from '../../lib/utils';
import { DialogFrame } from '../ui/DialogFrame';
import { ClipPlayer } from './clips/ClipPlayer';
import { ClipHead, useClipScene } from './clips/ClipHead';
import type { ClipId } from './helpClips';

interface Props {
  id: ClipId;
  title: string;
  /** From below, the full width, on a phone (a window from 640px up). */
  sheet: boolean;
  onLoop?: (n: number) => void;
  onClose: () => void;
}

export default function HelpClipModal({ id, title, sheet, onLoop, onClose }: Props) {
  const titleId = useId();
  const scene = useClipScene(id);
  return (
    <DialogFrame
      onClose={onClose}
      labelledBy={titleId}
      closeOnOutside
      overlayClassName={cn('flex justify-center', sheet ? 'items-end sm:items-center sm:p-4' : 'items-center p-4')}
      panelClassName={cn(
        'relative w-full max-w-[760px] bg-surface p-4 text-content shadow-2xl',
        sheet ? 'seen-enter-rise rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl' : 'seen-enter-dialog rounded-2xl',
      )}
    >
      <div data-sheet={String(sheet)}>
        <ClipHead titleId={titleId} title={title} scene={scene} onClose={onClose} big />
        {scene ? <ClipPlayer scene={scene} onLoop={onLoop} big /> : <div className="aspect-[356/210] w-full animate-pulse rounded-xl bg-surface-muted" />}
      </div>
    </DialogFrame>
  );
}
