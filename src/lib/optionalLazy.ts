import React from 'react';
import { isChunkLoadError } from './chunkRecovery';

/**
 * React.lazy for a part the page works without (the assistant's button).
 * ErrorBoundary loads the whole page again when a code file is missing; for
 * such a part that closes the window the user has open. So a file that does
 * not come is asked for twice more, then the part is left out until the next
 * page load. A real fault in its code still reaches the boundary.
 */
const RETRY_AFTER_MS = [3_000, 15_000];

type Part<P> = { default: React.ComponentType<P> };

/** The failed file's address, which Chrome and Firefox put in the message. */
const addressIn = (error: unknown) => /https?:\/\/[^\s?#]+\.js/.exec((error as Error).message)?.[0];

export function optionalLazy<P extends object>(load: () => Promise<Part<P>>, again: (address: string) => Promise<Part<P>> = (address) => import(/* @vite-ignore */ address)): React.LazyExoticComponent<React.ComponentType<P>> {
  return React.lazy(async () => {
    let address: string | undefined;
    for (let attempt = 0; ; attempt++) {
      try {
        // Some Chromes keep a failed file as failed: only a new address is asked for again.
        const part = address ? await again(`${address}?again=${attempt}`) : await load();
        return part.default ? part : await load();
      } catch (error) {
        if (!isChunkLoadError(error)) throw error;
        address = addressIn(error) ?? address;
        const wait = RETRY_AFTER_MS[attempt];
        if (wait === undefined) return { default: (() => null) as React.ComponentType<P> };
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  });
}
