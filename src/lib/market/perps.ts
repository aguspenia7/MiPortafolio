import { TtlCache } from "@/lib/market/cache";
import { normalizeCandles } from "@/lib/market/yahoo";
import { Candle, MarketType, TIMEFRAME_SECONDS, Timeframe } from "@/lib/types";

export interface HyperliquidLiveQuote {
  price: number;
  venueSymbol: string;
  prevDayPx: number | null;
}

const xyzPriceCache = new TtlCache<Record<string, HyperliquidLiveQuote>>(6_000, 4);
const xyzCandleCache = new TtlCache<Candle[]>(5 * 60_000, 80);

export const COMMODITY_YAHOO_MAP: Record<string, string> = {
  GOLD: "GC=F",
  SILVER: "SI=F",
  BRENTOIL: "BZ=F",
  CL: "CL=F",
  COPPER: "HG=F",
  NATGAS: "NG=F",
  PLATINUM: "PL=F",
  PALLADIUM: "PA=F",
};

/** Pre-IPO / Hyperliquid-native synthetic perpetual tickers with no public Yahoo listing */
export const HYPERLIQUID_ONLY_TICKERS = new Set<string>([
  "SPCX",
  "OPENAI",
  "ANDURIL",
  "STRIPE",
  "KRAKEN",
  "REVOLUT",
  "DEEPSEEK",
  "XAI",
]);

export function resolveYahooTicker(symbol: string, market: MarketType): string {
  const clean = symbol.trim().toUpperCase();
  if (market === "COMMODITIES" && COMMODITY_YAHOO_MAP[clean]) {
    return COMMODITY_YAHOO_MAP[clean];
  }
  return COMMODITY_YAHOO_MAP[clean] ?? clean;
}

export function isHyperliquidOnlyTicker(symbol: string): boolean {
  return HYPERLIQUID_ONLY_TICKERS.has(symbol.trim().toUpperCase());
}

/**
 * Fetches ALL 170+ Hyperliquid HIP-3 `xyz` 24/7 perpetual mark prices in one HTTP call.
 * Covers TSLA, NVDA, SNDK, MU, SPCX, GOLD, SILVER, BRENTOIL, CL, PLTR, AMD, INTC, etc.
 */
export async function fetchHyperliquidXyzPrices(): Promise<
  Record<string, HyperliquidLiveQuote>
> {
  const cached = xyzPriceCache.get("all");
  if (cached) return cached;

  const out: Record<string, HyperliquidLiveQuote> = {};
  try {
    const res = await fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ type: "metaAndAssetCtxs", dex: "xyz" }),
    });
    if (!res.ok) return out;

    const json = (await res.json()) as [
      { universe?: Array<{ name?: string }> },
      Array<{ midPx?: string; markPx?: string; oraclePx?: string; prevDayPx?: string }>,
    ];
    const universe = json?.[0]?.universe ?? [];
    const ctxs = json?.[1] ?? [];

    for (let i = 0; i < universe.length; i++) {
      const rawName = universe[i]?.name;
      const ctx = ctxs[i];
      if (!rawName || !ctx) continue;

      const base = rawName.includes(":")
        ? rawName.split(":")[1].toUpperCase()
        : rawName.toUpperCase();

      const price = Number(ctx.midPx ?? ctx.markPx ?? ctx.oraclePx);
      if (!Number.isFinite(price) || price <= 0) continue;

      const prevDay = Number(ctx.prevDayPx);
      out[base] = {
        price,
        venueSymbol: rawName,
        prevDayPx: Number.isFinite(prevDay) && prevDay > 0 ? prevDay : null,
      };
    }

    if (Object.keys(out).length > 0) {
      xyzPriceCache.set("all", out);
    }
  } catch {
    // Non-fatal fallback
  }

  return out;
}

const HL_INTERVAL_MAP: Record<Timeframe, string> = {
  "15m": "15m",
  "1h": "1h",
  "4h": "4h",
  "1d": "1d",
};

interface RawHlCandle {
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string;
}

export async function fetchHyperliquidXyzCandles(
  symbol: string,
  timeframe: Timeframe,
  fromSec: number,
  toSec: number,
  warmupBars = 220,
): Promise<{ candles: Candle[]; source: string }> {
  const clean = symbol.trim().toUpperCase();
  const coin = `xyz:${clean}`;
  const tfSec = TIMEFRAME_SECONDS[timeframe];
  const startSec = Math.max(0, fromSec - warmupBars * tfSec);
  const cacheKey = `${coin}:${timeframe}:${startSec}:${toSec}`;
  const cached = xyzCandleCache.get(cacheKey);
  if (cached) {
    return { candles: cached, source: `Hyperliquid 24/7 Perp (${coin})` };
  }

  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      type: "candleSnapshot",
      req: {
        coin,
        interval: HL_INTERVAL_MAP[timeframe],
        startTime: startSec * 1000,
        endTime: toSec * 1000,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Hyperliquid HTTP ${res.status} para ${coin}`);
  }

  const rows = (await res.json()) as RawHlCandle[];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`Sin velas en Hyperliquid para ${coin} (${timeframe}).`);
  }

  const raw: Candle[] = rows.map((r) => ({
    time: Math.floor(Number(r.t) / 1000),
    open: Number(r.o),
    high: Number(r.h),
    low: Number(r.l),
    close: Number(r.c),
    volume: Number(r.v),
  }));

  const candles = normalizeCandles(raw);
  if (candles.length === 0) {
    throw new Error(`Velas vacías en Hyperliquid para ${coin}.`);
  }

  xyzCandleCache.set(cacheKey, candles);
  return { candles, source: `Hyperliquid 24/7 Perp (${coin})` };
}
