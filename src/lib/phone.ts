/**
 * Normalizes Ethiopian phone numbers into the standard +2519... / +2517... format.
 */
export function normalizeEthiopianPhone(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");

  if (cleaned.startsWith("+251")) {
    return cleaned;
  }
  if (cleaned.startsWith("251")) {
    return "+" + cleaned;
  }
  if (cleaned.startsWith("09") || cleaned.startsWith("07")) {
    return "+251" + cleaned.substring(1);
  }
  if (cleaned.startsWith("9") || cleaned.startsWith("7")) {
    return "+251" + cleaned;
  }
  return cleaned;
}
