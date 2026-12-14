/** The scenarios' shapes (moved from scenarios.ts as they were: seen-customer-videos-task.md). */
import type { Locator, Page } from '@playwright/test';

/** What scripts/videos/seed.ts gives the recorder (VIDEO_DEMO), all of it made up. */
export interface VideoDemo {
  ownerEmail: string;
  ownerPassword: string;
  newName: string;
  newEmail: string;
  newPhone: string;
  newPassword: string;
  /** Video 6's order: its number, the label of its status now, its tracking token. */
  orderNo: string;
  orderStatusLabel: string;
  trackToken: string;
  /** Video 7: the opening amount, the withdrawal, and what the drawer should hold at the close. */
  openingCash: number;
  withdrawal: number;
  expectedCash: number;
}

export interface Helpers {
  page: Page;
  mobile: boolean;
  demo: VideoDemo;
  /** Shows caption i (and ends the one before). */
  cap(i: number): void;
  pause(ms: number): Promise<void>;
  /** The pointer travels to it and presses; `dispatch` for a drawing's part the mouse cannot reach exactly. */
  tap(target: Locator, opts?: { dispatch?: boolean }): Promise<void>;
  typeIn(target: Locator, text: string, delay?: number): Promise<void>;
  /** The pointer travels to it (the page scrolls it into view); no press. */
  scrollTo(target: Locator): Promise<void>;
  /** The order page's two tabs, on a narrow screen only. */
  orderTab(form: Locator, name: 'pieces' | 'pay'): Promise<void>;
  /** Presses it if it shows within `ms` (a window only some orders get). */
  tapIfShown(target: Locator, ms?: number): Promise<boolean>;
}

export interface Scenario {
  no: number;
  of: number;
  slug: string;
  title: string;
  next: string;
  /** 'new' signs up on camera; 'new-after-signup' signs up first, off camera; 'owner' is the demo shop's owner. */
  who: 'new' | 'new-after-signup' | 'owner';
  start: string | null;
  caps: string[];
  /** Captions whose step may be dropped when its feature is off (founder question 2). */
  optionalCaps?: number[];
  run(h: Helpers): Promise<void>;
}
