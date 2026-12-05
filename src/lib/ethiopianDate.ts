import Kenat, { monthNames, Time, toEC } from "kenat";

export type EthLang = "am" | "en";

interface AddisDateTimeParts {
  gYear: number;
  gMonth: number;
  gDay: number;
  hour24: number;
  minute: number;
  hasTime: boolean;
}

const ADDIS_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Africa/Addis_Ababa",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

function parseToAddisParts(
  input: string | Date | null | undefined,
): AddisDateTimeParts | null {
  if (!input) return null;

  if (typeof input === "string") {
    const trimmed = input.trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      return {
        gYear: Number(dateOnlyMatch[1]),
        gMonth: Number(dateOnlyMatch[2]),
        gDay: Number(dateOnlyMatch[3]),
        hour24: 12,
        minute: 0,
        hasTime: false,
      };
    }
  }

  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const parts = ADDIS_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value || 0);

  return {
    gYear: pick("year"),
    gMonth: pick("month"),
    gDay: pick("day"),
    hour24: pick("hour") % 24,
    minute: pick("minute"),
    hasTime: true,
  };
}

function getAmharicPeriodLabel(hour24: number): string {
  if (hour24 < 6) return "ሌሊት";
  if (hour24 < 12) return "ጠዋት";
  if (hour24 < 18) return "ቀን";
  return "ማታ";
}

export function getEthiopianCalendarParts(
  input: string | Date | null | undefined = new Date(),
  lang: EthLang = "am",
): { year: number; month: number; day: number; monthName: string } | null {
  const parts = parseToAddisParts(input);
  if (!parts) return null;
  const ec = toEC(parts.gYear, parts.gMonth, parts.gDay);
  const names = lang === "am" ? monthNames.amharic : monthNames.english;
  return {
    year: ec.year,
    month: ec.month,
    day: ec.day,
    monthName: names[ec.month - 1] || String(ec.month),
  };
}

export function formatEthiopianDate(
  input: string | Date | null | undefined,
  options: {
    lang?: EthLang;
    showWeekday?: boolean;
    compact?: boolean;
    includeEra?: boolean;
  } = {},
): string {
  const {
    lang = "am",
    showWeekday = false,
    compact = false,
    includeEra = false,
  } = options;
  const parts = parseToAddisParts(input);
  if (!parts) return "—";

  const ec = toEC(parts.gYear, parts.gMonth, parts.gDay);
  if (compact) {
    const names = lang === "am" ? monthNames.amharic : monthNames.english;
    const monthName = names[ec.month - 1] || String(ec.month);
    return `${monthName} ${ec.day}`;
  }

  const kenat = new Kenat(`${ec.year}/${ec.month}/${ec.day}`);
  const formatted = kenat.format({
    lang: lang === "am" ? "amharic" : "english",
    showWeekday,
    useGeez: false,
  });

  if (!includeEra) return formatted;
  return lang === "am" ? `${formatted} ዓ.ም` : `${formatted} E.C.`;
}

export function formatEthiopianMonthYear(
  input: string | Date | null | undefined = new Date(),
  lang: EthLang = "am",
): string {
  const ec = getEthiopianCalendarParts(input, lang);
  if (!ec) return "—";
  return `${ec.monthName} ${ec.year}`;
}

export function formatEthiopianTime(
  input: string | Date | null | undefined,
  options: { lang?: EthLang; shortPeriod?: boolean } = {},
): string {
  const { lang = "am", shortPeriod = false } = options;
  const parts = parseToAddisParts(input);
  if (!parts || !parts.hasTime) return "—";

  const etTime = Time.fromGregorian(parts.hour24, parts.minute);
  const mm = String(etTime.minute).padStart(2, "0");

  if (shortPeriod) {
    return `${etTime.hour}:${mm}`;
  }

  const period =
    lang === "am"
      ? getAmharicPeriodLabel(parts.hour24)
      : etTime.period === "day"
        ? "day (LT)"
        : "night (LT)";

  return `${etTime.hour}:${mm} ${period}`;
}

export function formatEthiopianDateTime(
  input: string | Date | null | undefined,
  options: { lang?: EthLang; showWeekday?: boolean } = {},
): string {
  const { lang = "am", showWeekday = false } = options;
  const parts = parseToAddisParts(input);
  if (!parts) return "—";

  const dateStr = formatEthiopianDate(input, { lang, showWeekday });
  if (!parts.hasTime) return dateStr;
  return `${dateStr} · ${formatEthiopianTime(input, { lang })}`;
}

export function formatEthiopianYear(
  input: string | Date | null | undefined = new Date(),
): string {
  const ec = getEthiopianCalendarParts(input, "am");
  return ec ? `${ec.year} ዓ.ም` : "2019 ዓ.ም";
}

export function formatEthiopianWeekday(
  input: string | Date | null | undefined,
  lang: EthLang = "am",
): string {
  const parts = parseToAddisParts(input);
  if (!parts) return "";
  const ec = toEC(parts.gYear, parts.gMonth, parts.gDay);
  const kenat = new Kenat(`${ec.year}/${ec.month}/${ec.day}`);
  const full = kenat.format({
    lang: lang === "am" ? "amharic" : "english",
    showWeekday: true,
    useGeez: false,
  });
  return full.split(",")[0]?.trim() || "";
}
