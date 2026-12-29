import { HistoricalCandlesResponse, MarketType, Timeframe } from "@/lib/types";
import { fetchBinanceHistoricalCandles } from "./binance";
import { TtlCache } from "./cache";
import {
  fetchHyperliquidXyzCandles,
  isHyperliquidOnlyTicker,
  resolveYahooTicker,
} from "./perps";
import { fetchYahooHistoricalCandles } from "./yahoo";

const historyCache = new TtlCache<HistoricalCandlesResponse>(10 * 60_000, 180);

export interface FetchHistoricalParams {
  symbol: string;
  market: MarketType;
  timeframe: Timeframe;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  warmupBars?: number;
}

export function dateStringToUtcStartSec(dateStr: string): number {
  return Math.floor(Date.parse(`${dateStr}T00:00:00.000Z`) / 1000);
}

export function dateStringToUtcEndSec(dateStr: string): number {
  return Math.floor(Date.parse(`${dateStr}T23:59:59.000Z`) / 1000);
}

export function countWarmupAndInRange(
  candles: Array<{ time: number }>,
  visibleFromTime: number,
): { warmupCount: number; inRangeCount: number } {
  let warmupCount = 0;
  for (const c of candles) {
    if (c.time < visibleFromTime) warmupCount++;
    else break;
  }
  return {
    warmupCount,
    inRangeCount: Math.max(0, candles.length - warmupCount),
  };
}

export async function fetchHistoricalCandles(
  params: FetchHistoricalParams,
): Promise<HistoricalCandlesResponse> {
  const symbol = params.symbol.trim().toUpperCase();
  const market = params.market;
  const timeframe = params.timeframe;
  const warmupBars = Math.max(0, Math.min(500, params.warmupBars ?? 250));

  const fromSec = dateStringToUtcStartSec(params.fromDate);
  const rawToSec = dateStringToUtcEndSec(params.toDate);
  const nowSec = Math.floor(Date.now() / 1000);
  const effectiveToSec = Math.min(rawToSec, nowSec);
  const effectiveToDate = new Date(effectiveToSec * 1000).toISOString().slice(0, 10);

  if (!Number.isFinite(fromSec) || !Number.isFinite(effectiveToSec) || fromSec >= effectiveToSec) {
    throw new Error("La fecha 'Desde' debe ser anterior a la fecha 'Hasta'.");
  }

  const cacheKey = `${market}:${symbol}:${timeframe}:${params.fromDate}:${effectiveToDate}:${warmupBars}`;
  const cached = historyCache.get(cacheKey);
  if (cached) return cached;

  let rawResult: { candles: HistoricalCandlesResponse["candles"]; source: string; warning?: string };

  if (market === "CRYPTO") {
    rawResult = await fetchBinanceHistoricalCandles(
      symbol,
      timeframe,
      fromSec,
      effectiveToSec,
      warmupBars,
    );
  } else if (isHyperliquidOnlyTicker(symbol)) {
    const hl = await fetchHyperliquidXyzCandles(
      symbol,
      timeframe,
      fromSec,
      effectiveToSec,
      warmupBars,
    );
    rawResult = {
      candles: hl.candles,
      source: hl.source,
    };
  } else {
    const yahooTicker = resolveYahooTicker(symbol, market);
    try {
      const yRes = await fetchYahooHistoricalCandles(
        yahooTicker,
        timeframe,
        fromSec,
        effectiveToSec,
        warmupBars,
      );
      if (yRes.candles.length >= 40) {
        rawResult = yRes;
      } else {
        rawResult = await fetchHyperliquidXyzCandles(
          symbol,
          timeframe,
          fromSec,
          effectiveToSec,
          warmupBars,
        );
      }
    } catch {
      // Fallback seamlessly to Hyperliquid 24/7 perpetuals
      rawResult = await fetchHyperliquidXyzCandles(
        symbol,
        timeframe,
        fromSec,
        effectiveToSec,
        warmupBars,
      );
    }
  }

  const { warmupCount, inRangeCount } = countWarmupAndInRange(rawResult.candles, fromSec);

  const response: HistoricalCandlesResponse = {
    symbol,
    market,
    timeframe,
    fromDate: params.fromDate,
    toDate: effectiveToDate,
    visibleFromTime: fromSec,
    warmupCount,
    inRangeCount,
    candles: rawResult.candles,
    source: rawResult.source,
    warning: rawResult.warning,
    fetchedAt: new Date().toISOString(),
  };

  historyCache.set(cacheKey, response);
  return response;
}
