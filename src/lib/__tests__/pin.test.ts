import { describe, expect, it } from "vitest";
import {
  isValidFourDigitPin,
  sanitizePinInput,
  validatePinPair,
} from "../pin";

describe("4-digit numeric PIN helpers", () => {
  it("strips non-numeric characters and limits to 4 digits", () => {
    expect(sanitizePinInput("12ab3456")).toBe("1234");
    expect(sanitizePinInput("0a9-8*7")).toBe("0987");
  });

  it("validates strictly 4 numeric digits", () => {
    expect(isValidFourDigitPin("0000")).toBe(true);
    expect(isValidFourDigitPin("4829")).toBe(true);
    expect(isValidFourDigitPin("123")).toBe(false);
    expect(isValidFourDigitPin("12345")).toBe(false);
    expect(isValidFourDigitPin("12a4")).toBe(false);
  });

  it("validates matching confirmation pairs", () => {
    expect(validatePinPair("2580", "2580")).toEqual({ valid: true });
    expect(validatePinPair("2580", "2581")).toEqual({
      valid: false,
      reason: "MISMATCH",
    });
    expect(validatePinPair("12", "12")).toEqual({
      valid: false,
      reason: "INVALID_FORMAT",
    });
  });
});
