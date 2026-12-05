import { describe, expect, it } from "vitest";
import { normalizeEthiopianPhone } from "../phone";

describe("normalizeEthiopianPhone", () => {
  it("normalizes 09, 07, 9, 251, and +251 formats consistently", () => {
    expect(normalizeEthiopianPhone("0911 22 33 44")).toBe("+251911223344");
    expect(normalizeEthiopianPhone("0711223344")).toBe("+251711223344");
    expect(normalizeEthiopianPhone("911223344")).toBe("+251911223344");
    expect(normalizeEthiopianPhone("251911223344")).toBe("+251911223344");
    expect(normalizeEthiopianPhone("+251 911 223 344")).toBe("+251911223344");
  });
});
