import type { MarketType } from "@/lib/types";

export type MarketSessionKind =
  | "OPEN"
  | "PRE_MARKET"
  | "AFTER_HOURS"
  | "WEEKEND"
  | "HOLIDAY"
  | "CRYPTO_24_7";

export interface MarketSessionStatus {
  isOpen: boolean;
  session: MarketSessionKind;
  market: MarketType;
  label: string;
  shortLabel: string;
  scheduleNote: string;
  nyTimeLabel: string;
}

const holidayCache = new Map<number, Set<string>>();

function fmtYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function fmtUtcYmd(date: Date): string {
  return fmtYmd(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}

function observedFixedHoliday(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  if (dow === 6) {
    d.setUTCDate(d.getUTCDate() - 1);
  } else if (dow === 0) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return fmtUtcYmd(d);
}

function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  n: number,
): string {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const diff = (weekday - first.getUTCDay() + 7) % 7;
  const day = 1 + diff + (n - 1) * 7;
  return fmtYmd(year, month, day);
}

function lastWeekdayOfMonth(year: number, month: number, weekday: number): string {
  const last = new Date(Date.UTC(year, month, 0));
  const diff = (last.getUTCDay() - weekday + 7) % 7;
  return fmtYmd(year, month, last.getUTCDate() - diff);
}

/** Anonymous Gregorian Computus algorithm for Easter Sunday (UTC), then −2 days for Good Friday. */
function goodFridayOfYear(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = new Date(Date.UTC(year, month - 1, day));
  easter.setUTCDate(easter.getUTCDate() - 2);
  return fmtUtcYmd(easter);
}

function getUsMarketHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const set = new Set<string>([
    observedFixedHoliday(year, 1, 1), // New Year's Day
    nthWeekdayOfMonth(year, 1, 1, 3), // MLK Jr. Day (3rd Mon Jan)
    nthWeekdayOfMonth(year, 2, 1, 3), // Presidents' Day (3rd Mon Feb)
    goodFridayOfYear(year), // Good Friday
    lastWeekdayOfMonth(year, 5, 1), // Memorial Day (last Mon May)
    observedFixedHoliday(year, 6, 19), // Juneteenth
    observedFixedHoliday(year, 7, 4), // Independence Day
    nthWeekdayOfMonth(year, 9, 1, 1), // Labor Day (1st Mon Sep)
    nthWeekdayOfMonth(year, 11, 4, 4), // Thanksgiving Day (4th Thu Nov)
    observedFixedHoliday(year, 12, 25), // Christmas Day
  ]);

  // If next year's Jan 1 falls on Saturday, NYSE observes it on Dec 31 of `year`
  const nextJan1 = new Date(Date.UTC(year + 1, 0, 1));
  if (nextJan1.getUTCDay() === 6) {
    set.add(fmtYmd(year, 12, 31));
  }

  holidayCache.set(year, set);
  return set;
}

export function isUsMarketHoliday(ymd: string): boolean {
  const year = Number(ymd.slice(0, 4));
  if (!Number.isFinite(year)) return false;
  return getUsMarketHolidays(year).has(ymd);
}

const NY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function isRegularMarketOpen(
  market: MarketType,
  now = new Date(),
): MarketSessionStatus {
  if (market === "CRYPTO") {
    return {
      isOpen: true,
      session: "CRYPTO_24_7",
      market,
      label: "Mercado cripto abierto 24/7",
      shortLabel: "Cripto 24/7",
      scheduleNote: "Criptomonedas operan 24/7 en Binance Spot",
      nyTimeLabel: "24/7",
    };
  }

  const parts = NY_FORMATTER.formatToParts(now);
  const partMap = new Map(parts.map((p) => [p.type, p.value]));
  const year = partMap.get("year") ?? "2027";
  const month = partMap.get("month") ?? "01";
  const day = partMap.get("day") ?? "01";
  const weekday = partMap.get("weekday") ?? "Mon";
  const rawHour = Number(partMap.get("hour") ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(partMap.get("minute") ?? "0");

  const nyDate = `${year}-${month}-${day}`;
  const nyTimeLabel = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ET`;
  const minutes = hour * 60 + minute;
  const scheduleNote =
    "Horario regular: Lun–Vie 09:30–16:00 ET (sin pre-market ni after-hours)";

  if (weekday === "Sat" || weekday === "Sun") {
    return {
      isOpen: false,
      session: "WEEKEND",
      market,
      label: "Fin de semana (mercado cerrado)",
      shortLabel: "Mercado cerrado",
      scheduleNote,
      nyTimeLabel,
    };
  }

  if (isUsMarketHoliday(nyDate)) {
    return {
      isOpen: false,
      session: "HOLIDAY",
      market,
      label: "Feriado EE.UU. (mercado cerrado)",
      shortLabel: "Feriado EE.UU.",
      scheduleNote,
      nyTimeLabel,
    };
  }

  if (minutes < 9 * 60 + 30) {
    return {
      isOpen: false,
      session: "PRE_MARKET",
      market,
      label: "Pre-market (mercado cerrado)",
      shortLabel: "Pre-market",
      scheduleNote,
      nyTimeLabel,
    };
  }

  if (minutes >= 16 * 60) {
    return {
      isOpen: false,
      session: "AFTER_HOURS",
      market,
      label: "After-hours (mercado cerrado)",
      shortLabel: "After-hours",
      scheduleNote,
      nyTimeLabel,
    };
  }

  return {
    isOpen: true,
    session: "OPEN",
    market,
    label: "Mercado abierto (NYSE/NASDAQ)",
    shortLabel: "Mercado abierto",
    scheduleNote,
    nyTimeLabel,
  };
}
