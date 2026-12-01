/**
 * The account password rule, one place for the shop owner's and the referral
 * partner's sign-up (seen-referral-program-fix-unify-task.md, phase 4): at
 * least 8 characters with letters and digits -- the auth server's own rule
 * (minimum_password_length 8, letters_digits; P6 / SECURITY-17).
 */
export function isAcceptablePassword(pass: string): boolean {
  return pass.length >= 8 && /\p{L}/u.test(pass) && /[0-9]/.test(pass);
}

/** 0-4: its length, a capital, a digit, a symbol (the sign-up meter). */
export function passwordStrength(pass: string): number {
  if (!pass) return 0;
  let strength = 0;
  if (pass.length >= 8) strength += 1;
  if (/[A-Z]/.test(pass)) strength += 1;
  if (/[0-9]/.test(pass)) strength += 1;
  if (/[^A-Za-z0-9]/.test(pass)) strength += 1;
  return strength;
}
