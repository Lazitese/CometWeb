import { describe, expect, it } from "vitest";
import { calculateDistanceMeters, cleanDisplayLocation } from "../geo";

describe("Geo helpers", () => {
  it("computes ~0m for identical points and reasonable meters for nearby points", () => {
    expect(calculateDistanceMeters(9.0222, 38.7468, 9.0222, 38.7468)).toBe(0);
    const dist = calculateDistanceMeters(9.0222, 38.7468, 9.0225, 38.7468);
    expect(dist).toBeGreaterThan(25);
    expect(dist).toBeLessThan(45);
  });

  it("cleans GPS artifacts from display strings", () => {
    expect(
      cleanDisplayLocation("አዲስ አበባ (±12m) [GPS] 9.0222° N"),
    ).toBe("አዲስ አበባ");
  });
});
