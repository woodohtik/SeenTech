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

export function optionalLazy<P extends object>(load: () => Promise<{ default: React.ComponentType<P> }>): React.LazyExoticComponent<React.ComponentType<P>> {
  return React.lazy(async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await load();
      } catch (error) {
        if (!isChunkLoadError(error)) throw error;
        const wait = RETRY_AFTER_MS[attempt];
        if (wait === undefined) return { default: (() => null) as React.ComponentType<P> };
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  });
}
