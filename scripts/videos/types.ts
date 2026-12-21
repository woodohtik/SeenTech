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
  /**
   * Step i begins (seen-customer-videos-fix-task.md, ف4): the step before holds its time first (3 s at least,
   * 1.2 s after its last action), then this waits for the step's own element to show, then its caption comes
   * with the spotlight on that element. The element is what the step's check looks for at its middle (ف5).
   * An element of another tab (openTab) brings that tab on screen.
   */
  cap(i: number, target: Locator): Promise<void>;
  pause(ms: number): Promise<void>;
  /** The pointer travels to it, the spotlight comes, then the press; `dispatch` for a drawing's part the mouse cannot reach exactly. */
  tap(target: Locator, opts?: { dispatch?: boolean }): Promise<void>;
  /** As tap, then the text, at 90 ms a letter or 140 ms a digit; the spotlight stays on the field. */
  typeIn(target: Locator, text: string): Promise<void>;
  /** The pointer travels to it (the page scrolls it into view); no press. */
  scrollTo(target: Locator): Promise<void>;
  /** The spotlight on what a step brought (a saved order, a warning), with no pointer; the step's check then looks for it. */
  spot(target: Locator): Promise<void>;
  /** The order page's two tabs, on a narrow screen only. */
  orderTab(form: Locator, name: 'pieces' | 'measures' | 'prefs' | 'pay'): Promise<void>;
  /** Presses it if it shows within `ms` (a window only some orders get). */
  tapIfShown(target: Locator, ms?: number): Promise<boolean>;
  /** A page opened in a tab beside the app, out of sight until a step's element is on it (a customer's link). */
  openTab(url: string): Promise<Page>;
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
