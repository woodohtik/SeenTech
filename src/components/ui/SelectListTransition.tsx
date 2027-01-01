import React, { Fragment } from 'react';
import { Transition } from '@headlessui/react';
import { useCloseEnds } from '../../hooks/useCloseEnds';

/** The closing animation is 100ms; the rest is for a slow phone. */
const GONE_AFTER_MS = 300;

/** SmartSelect's list coming and going. `onGone`: the list has left the page (called again if it had to be taken off). */
export function SelectListTransition({ open, onGone, children }: { open: boolean; onGone?: () => void; children: React.ReactElement }) {
  const round = useCloseEnds(open, GONE_AFTER_MS, onGone);
  return (
    <Transition
      key={round}
      as={Fragment}
      enter="transition ease-out duration-150"
      enterFrom="opacity-0 -translate-y-2 scale-95"
      enterTo="opacity-100 translate-y-0 scale-100"
      leave="transition ease-in duration-100"
      leaveFrom="opacity-100 translate-y-0 scale-100"
      leaveTo="opacity-0 -translate-y-2 scale-95"
      afterLeave={onGone}
    >
      {children}
    </Transition>
  );
}
