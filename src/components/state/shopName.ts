/** The open shop's name, for a screen that stands outside the app's own state (ErrorBoundary). */
let name: string | undefined;
export const rememberShopName = (v: string | null | undefined): void => { name = v?.trim() || undefined; };
export const lastShopName = (): string | undefined => name;
