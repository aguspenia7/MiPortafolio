import { Candle, TIMEFRAME_SECONDS, Timeframe } from "@/lib/types";

const BINANCE_REST_HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
  "https://api1.binance.com",
];

const MAX_PAGES = 30;
const PAGE_LIMIT = 1000;
const MAX_SPAN_SECONDS = 730 * 24 * 60 * 60; // 2 years
const BATCH_CONCURRENCY = 4;

type RawBinanceKline = [
  number, // Open time (ms)
  string, // Open
  string, // High
  string, // Low
  string, // Close
  string, // Volume
  number, // Close time (ms)
  ...unknown[],
];

export interface BinanceHistoryResult {
  candles: Candle[];
  source: string;
  warning?: string;
}

export function normalizeBinanceKlines(rows: RawBinanceKline[]): Candle[] {
  const byTime = new Map<number, Candle>();

  for (const row of rows) {
    const time = Math.floor(Number(row[0]) / 1000);
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    const volume = Number(row[5]);

    if (
      !Number.isFinite(time) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      high <= 0 ||
      low <= 0 ||
      close <= 0
    ) {
      continue;
    }

    byTime.set(time, {
      time,
      open,
      high,
      low,
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    });
  }

  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

async function fetchBinanceKlinesPage(
  symbol: string,
  timeframe: Timeframe,
  startMs: number,
  endMs: number,
  timeoutMs = 10_000,
): Promise<{ rows: RawBinanceKline[]; host: string }> {
  const query = `/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${timeframe}&startTime=${Math.floor(startMs)}&endTime=${Math.floor(endMs)}&limit=${PAGE_LIMIT}`;
  let lastStatus = 0;
  let lastError: unknown = null;

  for (const host of BINANCE_REST_HOSTS) {
    try {
      const res = await fetch(`${host}${query}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Accept: "application/json" },
      });

      if (res.ok) {
        const rows = (await res.json()) as RawBinanceKline[];
        return { rows, host };
      }

      if (res.status === 400) {
        const text = await res.text().catch(() => "");
        if (text.includes("-1121")) {
          throw new Error(`Par ${symbol} no encontrado en Binance.`);
        }
      }

      lastStatus = res.status;
    } catch (err) {
      if (err instanceof Error && err.message.includes("no encontrado en Binance")) {
        throw err;
      }
      lastError = err;
    }
  }

  if (lastStatus > 0) {
    throw new Error(`Binance API devolvió HTTP ${lastStatus} para ${symbol}`);
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`No se pudo conectar con Binance API para ${symbol}`);
}

export function buildBinancePageRanges(
  startSec: number,
  endSec: number,
  timeframe: Timeframe,
): { ranges: Array<{ startMs: number; endMs: number }>; warning?: string } {
  const tfSec = TIMEFRAME_SECONDS[timeframe];
  const warnings: string[] = [];

  let effectiveStartSec = startSec;
  const maxAllowedStartSec = endSec - MAX_SPAN_SECONDS;
  if (effectiveStartSec < maxAllowedStartSec) {
    effectiveStartSec = maxAllowedStartSec;
    warnings.push("El rango solicitado para Binance se limitó al máximo de 2 años.");
  }

  const maxBarsSpanSec = MAX_PAGES * PAGE_LIMIT * tfSec;
  if (endSec - effectiveStartSec > maxBarsSpanSec) {
    effectiveStartSec = endSec - maxBarsSpanSec;
    const maxDays = Math.floor(maxBarsSpanSec / 86400);
    warnings.push(
      `En temporalidad ${timeframe}, la descarga se limitó a ${MAX_PAGES * PAGE_LIMIT} velas (~${maxDays} días) para mantener la respuesta ágil.`,
    );
  }

  const chunkSec = PAGE_LIMIT * tfSec;
  const ranges: Array<{ startMs: number; endMs: number }> = [];

  let cursor = effectiveStartSec;
  while (cursor < endSec && ranges.length < MAX_PAGES) {
    const chunkEnd = Math.min(endSec, cursor + chunkSec);
    ranges.push({
      startMs: cursor * 1000,
      endMs: chunkEnd * 1000 - 1,
    });
    cursor = chunkEnd;
  }

  return {
    ranges,
    warning: warnings.length > 0 ? warnings.join(" ") : undefined,
  };
}

export async function fetchBinanceHistoricalCandles(
  symbol: string,
  timeframe: Timeframe,
  fromSec: number,
  toSec: number,
  warmupBars = 250,
): Promise<BinanceHistoryResult> {
  const cleanSymbol = symbol.trim().toUpperCase();
  const tfSec = TIMEFRAME_SECONDS[timeframe];
  const nowSec = Math.floor(Date.now() / 1000);
  const clampedToSec = Math.min(toSec, nowSec);
  const startWithWarmupSec = Math.max(0, fromSec - warmupBars * tfSec);

  if (clampedToSec <= startWithWarmupSec) {
    throw new Error("El rango de fechas solicitado para Binance no es válido.");
  }

  const { ranges, warning } = buildBinancePageRanges(startWithWarmupSec, clampedToSec, timeframe);
  const allRows: RawBinanceKline[] = [];
  let usedHost = BINANCE_REST_HOSTS[0];

  for (let i = 0; i < ranges.length; i += BATCH_CONCURRENCY) {
    const batch = ranges.slice(i, i + BATCH_CONCURRENCY);
    const settled = await Promise.all(
      batch.map((range) =>
        fetchBinanceKlinesPage(cleanSymbol, timeframe, range.startMs, range.endMs),
      ),
    );
    for (const page of settled) {
      usedHost = page.host;
      if (Array.isArray(page.rows) && page.rows.length > 0) {
        allRows.push(...page.rows);
      }
    }
  }

  const candles = normalizeBinanceKlines(allRows);
  if (candles.length === 0) {
    throw new Error(
      `No se encontraron velas históricas en Binance para ${cleanSymbol} (${timeframe}).`,
    );
  }

  const sourceHost = usedHost.replace("https://", "");
  return {
    candles,
    source: `Binance Public API (${sourceHost})`,
    warning,
  };
}
