import { z } from "zod";
import { prisma } from "@/lib/db";
import { fetchHistoricalCandles } from "@/lib/market";
import { fetchHyperliquidXyzPrices } from "@/lib/market/perps";
import {
  AssetRegimeSnapshot,
  computeAssetRegime,
  runAutonomousPortfoliosEngine,
} from "@/lib/paper/autonomous";
import {
  RadarPatternSummary,
  RadarSignal,
  scanAssetPatterns,
} from "@/lib/radar/evaluator";
import { ensureDefaultWatchlist } from "@/lib/radar/watchlist";
import { MarketType, Timeframe } from "@/lib/types";

export const radarScanParamsSchema = z.object({
  marketFilter: z.enum(["ALL", "CRYPTO", "USA", "COMMODITIES"]).default("ALL"),
  timeframes: z
    .array(z.enum(["1h", "4h", "1d"]))
    .min(1)
    .max(3)
    .default(["4h"]),
  lookbackDays: z.coerce.number().int().min(180).max(730).default(730),
  minWinRatePct: z.coerce.number().min(0).max(95).default(55),
  minTrades: z.coerce.number().int().min(1).max(100).default(6),
  minProfitFactor: z.coerce.number().min(0).max(10).default(1.1),
  maxSignalAgeBars: z.coerce.number().int().min(0).max(5).default(2),
  sideFilter: z.enum(["ALL", "LONG", "SHORT"]).default("ALL"),
});

export type RadarScanParams = z.infer<typeof radarScanParamsSchema>;

export interface RadarScanResult {
  activeSignals: RadarSignal[];
  topPatterns: RadarPatternSummary[];
  scannedPairs: number;
  lookbackDays: number;
  fromDate: string;
  toDate: string;
  elapsedMs: number;
  scannedAt: string;
  warnings: string[];
  autoOpenedCount: number;
  autoOpenedSymbols: string[];
}

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function executeRadarScan(params: RadarScanParams): Promise<RadarScanResult> {
  const startedAt = Date.now();
  const {
    marketFilter,
    timeframes,
    lookbackDays,
    minWinRatePct,
    minTrades,
    minProfitFactor,
    maxSignalAgeBars,
    sideFilter,
  } = params;

  await ensureDefaultWatchlist();
  const [watchlist, hlPrices] = await Promise.all([
    prisma.radarWatchlistItem.findMany({
      where: {
        enabled: true,
        ...(marketFilter !== "ALL" ? { market: marketFilter } : {}),
      },
      orderBy: [{ market: "asc" }, { symbol: "asc" }],
    }),
    marketFilter === "CRYPTO"
      ? Promise.resolve({} as Record<string, { price: number; venueSymbol: string }>)
      : fetchHyperliquidXyzPrices(),
  ]);

  const now = new Date();
  const toDate = toDateStr(now);
  const fromObj = new Date(now);
  fromObj.setUTCDate(fromObj.getUTCDate() - lookbackDays);
  const fromDate = toDateStr(fromObj);

  if (watchlist.length === 0) {
    return {
      activeSignals: [],
      topPatterns: [],
      scannedPairs: 0,
      lookbackDays,
      fromDate,
      toDate,
      elapsedMs: Date.now() - startedAt,
      scannedAt: new Date().toISOString(),
      warnings: ["No hay activos habilitados en la watchlist para ese filtro."],
      autoOpenedCount: 0,
      autoOpenedSymbols: [],
    };
  }

  const tasks: Array<{ symbol: string; market: MarketType; timeframe: Timeframe }> = [];
  for (const item of watchlist) {
    for (const tf of timeframes) {
      tasks.push({
        symbol: item.symbol,
        market: item.market as MarketType,
        timeframe: tf,
      });
    }
  }

  const activeSignals: RadarSignal[] = [];
  const topPatterns: RadarPatternSummary[] = [];
  const assetRegimes: Record<string, AssetRegimeSnapshot> = {};
  const warnings: string[] = [];

  const BATCH_SIZE = 10;
  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const batch = tasks.slice(i, i + BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (task) => {
        try {
          const history = await fetchHistoricalCandles({
            symbol: task.symbol,
            market: task.market,
            timeframe: task.timeframe,
            fromDate,
            toDate,
            warmupBars: 220,
          });
          return { task, history, err: null as string | null };
        } catch (err) {
          return {
            task,
            history: null,
            err: err instanceof Error ? err.message : `Error en ${task.symbol}`,
          };
        }
      }),
    );

    for (const item of settled) {
      if (item.err || !item.history) {
        warnings.push(`${item.task.symbol} (${item.task.timeframe}): ${item.err}`);
        continue;
      }

      const hlQuote =
        item.task.market !== "CRYPTO"
          ? hlPrices[item.task.symbol.toUpperCase()]
          : undefined;
      const liveVenue =
        item.task.market === "CRYPTO"
          ? "BINANCE_24_7"
          : hlQuote
            ? "HYPERLIQUID_24_7"
            : "YAHOO_MARKET";

      const regime = computeAssetRegime(item.history.candles, {
        symbol: item.task.symbol,
        market: item.task.market,
        timeframe: item.task.timeframe,
        livePriceOverride: hlQuote?.price,
        liveVenue,
      });
      if (regime) {
        assetRegimes[regime.symbol] = regime;
      }

      const scan = scanAssetPatterns(
        item.history.candles,
        item.history.visibleFromTime,
        {
          symbol: item.task.symbol,
          market: item.task.market,
          timeframe: item.task.timeframe,
          fromDate: item.history.fromDate,
          toDate: item.history.toDate,
          source: item.history.source,
          warning: item.history.warning,
          livePriceOverride: hlQuote?.price,
          liveVenue,
        },
        {
          minWinRatePct,
          minTrades,
          minProfitFactor,
          maxSignalAgeBars,
          sideFilter,
        },
      );

      activeSignals.push(...scan.activeSignals);
      topPatterns.push(...scan.topPatterns);
    }
  }

  if (activeSignals.length > 0) {
    const keys = activeSignals.map((s) => s.signalKey);
    const existing = await prisma.radarSignalLog.findMany({
      where: { signalKey: { in: keys } },
      select: { signalKey: true },
    });
    const existingSet = new Set(existing.map((e) => e.signalKey));

    for (const sig of activeSignals) {
      if (!existingSet.has(sig.signalKey)) {
        sig.isNew = true;
        try {
          await prisma.radarSignalLog.create({
            data: {
              signalKey: sig.signalKey,
              symbol: sig.symbol,
              market: sig.market,
              timeframe: sig.timeframe,
              patternId: sig.patternId,
              patternName: sig.patternName,
              side: sig.side,
              candleTime: new Date(sig.signalTime * 1000),
              entryPrice: sig.entryPrice,
              stopLoss: sig.stopLoss,
              takeProfit: sig.takeProfit,
              winRatePct: sig.winRatePct,
              wilsonWinRatePct: sig.wilsonWinRatePct,
              profitFactor: sig.profitFactor,
              totalTrades: sig.totalTrades,
            },
          });
        } catch {
          // ignore duplicate race
        }
      } else {
        sig.isNew = false;
      }
    }
  }

  activeSignals.sort((a, b) => {
    if (a.barsAgo !== b.barsAgo) return a.barsAgo - b.barsAgo;
    if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
    return b.wilsonWinRatePct - a.wilsonWinRatePct;
  });

  topPatterns.sort((a, b) => {
    if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
    if (b.wilsonWinRatePct !== a.wilsonWinRatePct) {
      return b.wilsonWinRatePct - a.wilsonWinRatePct;
    }
    return b.profitFactor - a.profitFactor;
  });

  const autoResult = await runAutonomousPortfoliosEngine(activeSignals, assetRegimes);

  return {
    activeSignals,
    topPatterns: topPatterns.slice(0, 80),
    scannedPairs: tasks.length,
    lookbackDays,
    fromDate,
    toDate,
    elapsedMs: Date.now() - startedAt,
    scannedAt: new Date().toISOString(),
    warnings: warnings.slice(0, 6),
    autoOpenedCount: autoResult.totalOpened,
    autoOpenedSymbols: autoResult.openedSymbols.slice(0, 12),
  };
}
