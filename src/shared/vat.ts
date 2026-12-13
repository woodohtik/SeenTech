/**
 * seen-b2b-tax-invoice-official-task.md, phase 1 item 2: a Saudi VAT number is 15
 * digits that start and end with 3. The same rule runs on the server
 * (app_is_valid_saudi_vat) before a tax invoice for a business is issued.
 */
export function isValidSaudiVat(value: string | null | undefined): boolean {
  return /^3\d{13}3$/.test((value ?? '').trim());
}

/** A Saudi IBAN: SA and 22 digits. Spaces are allowed between the groups. */
export function isValidSaudiIban(value: string | null | undefined): boolean {
  return /^SA\d{22}$/.test(normalizeIban(value));
}

/** The IBAN as it is saved: capitals, no spaces. */
export function normalizeIban(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, '').toUpperCase();
}

/** The IBAN as it is printed: groups of four. */
export function groupedIban(value: string | null | undefined): string {
  return normalizeIban(value).replace(/(.{4})(?=.)/g, '$1 ');
}
