import { describe, expect, it } from "vitest";
import {
  formatEthiopianDate,
  formatEthiopianDateTime,
  formatEthiopianTime,
  getEthiopianCalendarParts,
} from "../ethiopianDate";

describe("ethiopianDate (kenat)", () => {
  it("converts Gregorian ISO date-only string to Ethiopian calendar date", () => {
    const parts = getEthiopianCalendarParts("2026-12-05", "am");
    expect(parts).toEqual({
      year: 2019,
      month: 3,
      day: 26,
      monthName: "ህዳር",
    });
    expect(formatEthiopianDate("2026-12-05", { lang: "am" })).toBe("ህዳር 26 2019");
    expect(
      formatEthiopianDate("2026-12-05", { lang: "en", includeEra: true }),
    ).toBe("Hidar 26 2019 E.C.");
  });

  it("formats Addis Ababa timestamps in authentic Ethiopian 12-hour clock without zero-minute glitches", () => {
    // 16:40Z == 19:40 EAT == 1:40 ማታ (night LT)
    expect(
      formatEthiopianTime("2026-12-05T16:40:00Z", { lang: "am" }),
    ).toBe("1:40 ማታ");
    // 09:00Z == 12:00 EAT == 6:00 ቀን (day LT)
    expect(
      formatEthiopianTime("2026-12-05T09:00:00Z", { lang: "am" }),
    ).toBe("6:00 ቀን");
    // 06:05Z == 09:05 EAT == 3:05 ጠዋት
    expect(
      formatEthiopianTime("2026-12-05T06:05:00Z", { lang: "en" }),
    ).toBe("3:05 day (LT)");
  });

  it("formats full Ethiopian date and time together", () => {
    expect(
      formatEthiopianDateTime("2026-12-05T16:40:00Z", { lang: "am" }),
    ).toBe("ህዳር 26 2019 · 1:40 ማታ");
  });

  it("returns placeholder for missing or invalid dates", () => {
    expect(formatEthiopianDate(null)).toBe("—");
    expect(formatEthiopianTime("not-a-date")).toBe("—");
  });
});
