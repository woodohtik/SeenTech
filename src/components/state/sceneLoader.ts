import type React from 'react';
import type { SceneProps } from './scene/Scene';

/** The drawing is a file of its own: the words never wait for it, and a screen without it is still whole. */
type SceneView = React.ComponentType<SceneProps>;
let ready: SceneView | null = null;
export const readyScene = (): SceneView | null => ready;
export const loadScene = (): Promise<SceneView> => import('./scene/Scene').then((m) => (ready = m.default));
