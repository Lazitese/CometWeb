/**
 * Strict 4-digit numeric-only PIN validation helpers.
 */

export function sanitizePinInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 4);
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function validatePinPair(
  pin: string,
  confirmPin: string,
): { valid: boolean; reason?: "INVALID_FORMAT" | "MISMATCH" } {
  if (!isValidFourDigitPin(pin)) {
    return { valid: false, reason: "INVALID_FORMAT" };
  }
  if (pin !== confirmPin) {
    return { valid: false, reason: "MISMATCH" };
  }
  return { valid: true };
}
