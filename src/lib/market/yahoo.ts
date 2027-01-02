import { Candle, TIMEFRAME_SECONDS, Timeframe } from "@/lib/types";
import { TtlCache } from "./cache";

const YAHOO_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json",
};

const DAY_SEC = 24 * 60 * 60;

export const YAHOO_MAX_LOOKBACK_DAYS: Record<Timeframe, number | null> = {
  "15m": 59,
  "1h": 725,
  "4h": 725,
  "1d": null,
};

export interface YahooHistoryResult {
  candles: Candle[];
  source: string;
  warning?: string;
}

export function aggregateCandlesTo4h(hourlyCandles: Candle[]): Candle[] {
  const bucketSeconds = 4 * 3600;
  const buckets = new Map<number, Candle>();

  for (const c of hourlyCandles) {
    const bucketTime = Math.floor(c.time / bucketSeconds) * bucketSeconds;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, {
        time: bucketTime,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

export function normalizeCandles(raw: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();

  for (const c of raw) {
    if (
      !Number.isFinite(c.time) ||
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      c.open <= 0 ||
      c.high <= 0 ||
      c.low <= 0 ||
      c.close <= 0
    ) {
      continue;
    }
    byTime.set(Math.floor(c.time), {
      time: Math.floor(c.time),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: Number.isFinite(c.volume) && c.volume >= 0 ? c.volume : 0,
      ...(typeof c.rawClose === "number" && Number.isFinite(c.rawClose) && c.rawClose > 0
        ? { rawClose: c.rawClose }
        : {}),
    });
  }

  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

export function clampYahooWindow(
  fromSec: number,
  toSec: number,
  timeframe: Timeframe,
  warmupBars: number,
  nowSec = Math.floor(Date.now() / 1000),
): { startSec: number; endSec: number; warning?: string } {
  const endSec = Math.min(toSec, nowSec);
  const tfSec = TIMEFRAME_SECONDS[timeframe];

  // Add extra calendar padding on stocks to compensate for weekends & holidays
  const calendarFactor = timeframe === "1d" ? 1.55 : timeframe === "4h" ? 2.4 : 3.2;
  const warmupCalendarSec = Math.ceil(warmupBars * tfSec * calendarFactor);
  let startSec = fromSec - warmupCalendarSec;
  let warning: string | undefined;

  const maxLookbackDays = YAHOO_MAX_LOOKBACK_DAYS[timeframe];
  if (maxLookbackDays !== null) {
    const earliestAllowedSec = nowSec - maxLookbackDays * DAY_SEC;
    if (fromSec < earliestAllowedSec) {
      const earliestDate = new Date(earliestAllowedSec * 1000).toISOString().slice(0, 10);
      warning =
        timeframe === "15m"
          ? `Yahoo Finance limita las velas gratuitas de 15m a los últimos ~60 días (desde ${earliestDate}). El rango se ajustó automáticamente.`
          : `Yahoo Finance limita las velas gratuitas de ${timeframe} a los últimos ~2 años (desde ${earliestDate}). El rango se ajustó automáticamente.`;
    }
    if (startSec < earliestAllowedSec) {
      startSec = earliestAllowedSec;
    }
  }

  if (startSec >= endSec) {
    startSec = endSec - 30 * DAY_SEC;
  }

  return { startSec: Math.floor(startSec), endSec: Math.floor(endSec), warning };
}

interface YahooRestChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
        adjclose?: Array<{
          adjclose?: Array<number | null>;
        }>;
      };
    }>;
    error?: { description?: string } | null;
  };
}

async function fetchViaYahooFinance2(
  symbol: string,
  interval: "15m" | "60m" | "1d",
  startSec: number,
  endSec: number,
): Promise<Candle[]> {
  const mod = await import("yahoo-finance2");
  const yf = mod.default as unknown as {
    suppressNotices?: (notices: string[]) => void;
    chart: (
      sym: string,
      opts: {
        period1: Date;
        period2: Date;
        interval: "15m" | "60m" | "1d";
        includePrePost?: boolean;
      },
    ) => Promise<{
      quotes?: Array<{
        date?: Date;
        open?: number | null;
        high?: number | null;
        low?: number | null;
        close?: number | null;
        adjclose?: number | null;
        volume?: number | null;
      }>;
    }>;
  };

  if (typeof yf.suppressNotices === "function") {
    try {
      yf.suppressNotices(["yahooSurvey", "ripHistorical"]);
    } catch {
      // ignore if unsupported in version
    }
  }

  const chart = await yf.chart(symbol, {
    period1: new Date(startSec * 1000),
    period2: new Date(endSec * 1000),
    interval,
    includePrePost: false,
  });

  const quotes = chart.quotes ?? [];
  const raw: Candle[] = [];

  for (const q of quotes) {
    if (
      !q.date ||
      typeof q.open !== "number" ||
      typeof q.high !== "number" ||
      typeof q.low !== "number" ||
      typeof q.close !== "number"
    ) {
      continue;
    }
    const adj = q.adjclose;
    const useAdj =
      interval === "1d" &&
      typeof adj === "number" &&
      Number.isFinite(adj) &&
      adj > 0 &&
      q.close > 0;
    const factor = useAdj ? adj / q.close : 1;
    const validFactor =
      useAdj && Number.isFinite(factor) && factor > 0.15 && factor <= 1.05;

    raw.push({
      time: Math.floor(q.date.getTime() / 1000),
      open: validFactor ? q.open * factor : q.open,
      high: validFactor ? q.high * factor : q.high,
      low: validFactor ? q.low * factor : q.low,
      close: validFactor ? adj : q.close,
      rawClose: q.close,
      volume: typeof q.volume === "number" ? q.volume : 0,
    });
  }

  return normalizeCandles(raw);
}

async function fetchViaYahooRest(
  symbol: string,
  interval: "15m" | "60m" | "1d",
  startSec: number,
  endSec: number,
): Promise<Candle[]> {
  let lastError: unknown = null;

  for (const host of YAHOO_HOSTS) {
    try {
      const url = `${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&period1=${startSec}&period2=${endSec}&includePrePost=false`;
      const res = await fetch(url, {
        cache: "no-store",
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        lastError = new Error(`Yahoo REST HTTP ${res.status}`);
        continue;
      }

      const json = (await res.json()) as YahooRestChartResponse;
      if (json.chart?.error?.description) {
        lastError = new Error(json.chart.error.description);
        continue;
      }

      const item = json.chart?.result?.[0];
      const timestamps = item?.timestamp ?? [];
      const quote = item?.indicators?.quote?.[0];
      if (!quote || timestamps.length === 0) {
        lastError = new Error(`Sin datos de velas para ${symbol}`);
        continue;
      }

      const opens = quote.open ?? [];
      const highs = quote.high ?? [];
      const lows = quote.low ?? [];
      const closes = quote.close ?? [];
      const volumes = quote.volume ?? [];
      const adjCloses = item?.indicators?.adjclose?.[0]?.adjclose ?? [];

      const raw: Candle[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const t = timestamps[i];
        const o = opens[i];
        const h = highs[i];
        const l = lows[i];
        const c = closes[i];
        const v = volumes[i];
        const adj = adjCloses[i];

        if (
          typeof t !== "number" ||
          typeof o !== "number" ||
          typeof h !== "number" ||
          typeof l !== "number" ||
          typeof c !== "number"
        ) {
          continue;
        }
        const useAdj =
          interval === "1d" &&
          typeof adj === "number" &&
          Number.isFinite(adj) &&
          adj > 0 &&
          c > 0;
        const factor = useAdj ? adj / c : 1;
        const validFactor =
          useAdj && Number.isFinite(factor) && factor > 0.15 && factor <= 1.05;

        raw.push({
          time: t,
          open: validFactor ? o * factor : o,
          high: validFactor ? h * factor : h,
          low: validFactor ? l * factor : l,
          close: validFactor ? adj : c,
          rawClose: c,
          volume: typeof v === "number" ? v : 0,
        });
      }

      const normalized = normalizeCandles(raw);
      if (normalized.length > 0) return normalized;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`No se pudieron obtener velas de Yahoo Finance para ${symbol}`);
}

export async function fetchYahooHistoricalCandles(
  symbol: string,
  timeframe: Timeframe,
  fromSec: number,
  toSec: number,
  warmupBars = 250,
): Promise<YahooHistoryResult> {
  const cleanSymbol = symbol.trim().toUpperCase();
  const yahooInterval: "15m" | "60m" | "1d" =
    timeframe === "15m" ? "15m" : timeframe === "1d" ? "1d" : "60m";

  const { startSec, endSec, warning } = clampYahooWindow(fromSec, toSec, timeframe, warmupBars);

  let rawCandles: Candle[] = [];
  let source = "Yahoo Finance (yahoo-finance2)";

  try {
    rawCandles = await fetchViaYahooFinance2(cleanSymbol, yahooInterval, startSec, endSec);
  } catch {
    rawCandles = [];
  }

  if (rawCandles.length === 0) {
    rawCandles = await fetchViaYahooRest(cleanSymbol, yahooInterval, startSec, endSec);
    source = "Yahoo Finance (REST v8 fallback)";
  }

  const candles =
    timeframe === "4h" ? aggregateCandlesTo4h(rawCandles) : normalizeCandles(rawCandles);

  if (candles.length === 0) {
    throw new Error(
      `No se encontraron velas históricas en Yahoo Finance para ${cleanSymbol} (${timeframe}).`,
    );
  }

  return {
    candles,
    source: timeframe === "4h" ? `${source} · 4h agregadas` : source,
    warning,
  };
}

export interface YahooLiveFundamentals {
  forwardPe: number | null;
  trailingPe: number | null;
  evEbitda: number | null;
  operatingMarginPct: number | null;
  earningsGrowthPct: number | null;
  roePct: number | null;
  beta: number | null;
  dividendYieldPct: number | null;
  source: "Yahoo Finance";
}

const fundamentalsCache = new TtlCache<YahooLiveFundamentals | null>(6 * 60 * 60_000, 300);

function validFinite(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function round1Num(v: number | null): number | null {
  return v !== null ? Math.round(v * 10) / 10 : null;
}

function round2Num(v: number | null): number | null {
  return v !== null ? Math.round(v * 100) / 100 : null;
}

const NON_EQUITY_SPOT = new Set(["GOLD", "SILVER", "COPPER", "OIL", "USOIL", "NATGAS"]);

/**
 * Fetches ONLY real live fundamental metrics from Yahoo Finance `quoteSummary`.
 * Never fabricates or estimates missing ratios — returns `null` for unavailable fields.
 */
export async function fetchYahooLiveFundamentals(
  symbols: string[],
): Promise<Record<string, YahooLiveFundamentals>> {
  const unique = Array.from(
    new Set(
      symbols
        .map((s) => s.trim().toUpperCase())
        .filter(
          (s) =>
            Boolean(s) &&
            !s.endsWith("USDT") &&
            !s.endsWith("USDC") &&
            !NON_EQUITY_SPOT.has(s),
        ),
    ),
  );

  const out: Record<string, YahooLiveFundamentals> = {};
  const toFetch: string[] = [];
  for (const sym of unique) {
    const cached = fundamentalsCache.get(sym);
    if (cached !== undefined) {
      if (cached) out[sym] = cached;
    } else {
      toFetch.push(sym);
    }
  }
  if (toFetch.length === 0) return out;

  const mod = await import("yahoo-finance2").catch(() => null);
  if (!mod) return out;

  const yf = mod.default as unknown as {
    suppressNotices?: (notices: string[]) => void;
    quoteSummary?: (
      symbol: string,
      opts: { modules: Array<"summaryDetail" | "defaultKeyStatistics" | "financialData"> },
    ) => Promise<{
      summaryDetail?: {
        forwardPE?: number;
        trailingPE?: number;
        beta?: number;
        dividendYield?: number;
        trailingAnnualDividendYield?: number;
      };
      defaultKeyStatistics?: {
        forwardPE?: number;
        enterpriseToEbitda?: number;
        beta?: number;
        beta3Year?: number;
      };
      financialData?: {
        operatingMargins?: number;
        earningsGrowth?: number;
        returnOnEquity?: number;
      };
    }>;
  };

  if (typeof yf.suppressNotices === "function") {
    try {
      yf.suppressNotices(["yahooSurvey", "ripHistorical"]);
    } catch {
      // ignore
    }
  }
  if (typeof yf.quoteSummary !== "function") return out;

  const BATCH_SIZE = 6;
  for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
    const batch = toFetch.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map(async (sym) => {
        const timeoutPromise = new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), 4_500),
        );
        const queryPromise = yf
          .quoteSummary!(sym, {
            modules: ["summaryDetail", "defaultKeyStatistics", "financialData"],
          })
          .catch(() => null);

        const res = await Promise.race([queryPromise, timeoutPromise]);
        if (!res) {
          fundamentalsCache.set(sym, null);
          return null;
        }

        const sd = res.summaryDetail;
        const ks = res.defaultKeyStatistics;
        const fd = res.financialData;

        const forwardPe = round1Num(validFinite(sd?.forwardPE) ?? validFinite(ks?.forwardPE));
        const trailingPe = round1Num(validFinite(sd?.trailingPE));
        const evEbitda = round1Num(validFinite(ks?.enterpriseToEbitda));
        const opRaw = validFinite(fd?.operatingMargins);
        const egRaw = validFinite(fd?.earningsGrowth);
        const roeRaw = validFinite(fd?.returnOnEquity);
        const divRaw = validFinite(sd?.dividendYield) ?? validFinite(sd?.trailingAnnualDividendYield);
        const beta = round2Num(
          validFinite(sd?.beta) ?? validFinite(ks?.beta) ?? validFinite(ks?.beta3Year),
        );

        const parsed: YahooLiveFundamentals = {
          forwardPe: forwardPe !== null && forwardPe > 0 && forwardPe < 500 ? forwardPe : null,
          trailingPe: trailingPe !== null && trailingPe > 0 && trailingPe < 500 ? trailingPe : null,
          evEbitda: evEbitda !== null && evEbitda > 0 && evEbitda < 300 ? evEbitda : null,
          operatingMarginPct: opRaw !== null ? round1Num(opRaw * 100) : null,
          earningsGrowthPct: egRaw !== null ? round1Num(egRaw * 100) : null,
          roePct: roeRaw !== null ? round1Num(roeRaw * 100) : null,
          beta,
          dividendYieldPct: divRaw !== null && divRaw >= 0 && divRaw < 1 ? round2Num(divRaw * 100) : null,
          source: "Yahoo Finance",
        };

        const hasAny =
          parsed.forwardPe !== null ||
          parsed.trailingPe !== null ||
          parsed.evEbitda !== null ||
          parsed.operatingMarginPct !== null ||
          parsed.earningsGrowthPct !== null ||
          parsed.roePct !== null ||
          parsed.beta !== null ||
          parsed.dividendYieldPct !== null;

        if (!hasAny) {
          fundamentalsCache.set(sym, null);
          return null;
        }
        fundamentalsCache.set(sym, parsed);
        return { sym, parsed };
      }),
    );

    for (const item of settled) {
      if (item.status === "fulfilled" && item.value) {
        out[item.value.sym] = item.value.parsed;
      }
    }
  }

  return out;
}
