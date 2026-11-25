/** Pakistan mobile helpers shared by auth, profile, and checkout. */

const PK_MOBILE_RE = /^03\d{9}$/;

export function normalizePkMobile(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("92") && digits.length >= 12) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith("3")) {
    digits = `0${digits}`;
  }
  return digits.slice(0, 11);
}

export function isValidPkMobile(value: string): boolean {
  return PK_MOBILE_RE.test(normalizePkMobile(value));
}
