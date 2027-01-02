import { fetchHistoricalCandles } from "@/lib/market";
import { YahooLiveFundamentals, fetchYahooLiveFundamentals } from "@/lib/market/yahoo";
import {
  DEFAULT_GLOBAL_UNIVERSE,
  InvestorStrategyId,
  LIVE_START_YEAR,
  RiskProfile,
  getAnnualReplayYears,
  inferSymbolMarket,
} from "@/lib/paper/presets";

export { LIVE_START_YEAR, getAnnualReplayYears };
import { fetchLivePricesWithVenue } from "@/lib/paper/prices";
import { MarketType } from "@/lib/types";
import {
  AssetOpportunityAnalysis,
  OpportunityStatus,
  analyzeAssetOpportunity,
} from "./opportunities";
import {
  AnnualBacktestReport,
  PortfolioSimulationResult,
  SimulationAssetInput,
  simulateCalendarYears,
  simulatePortfolioOpportunities,
} from "./simulator";

export interface PortfolioStudyAndSimulationParams {
  symbols: string[];
  investorStrategy: InvestorStrategyId;
  riskProfile: RiskProfile | string;
  initialCapital: number;
  monthlyContributionUsd?: number;
  minCashReservePct: number;
  allocationPct: number;
  maxOpenPositions: number;
  feePct?: number;
  years?: 1 | 2 | 3;
}

export interface PortfolioStudyAndSimulationResult {
  opportunities: AssetOpportunityAnalysis[];
  simulation: PortfolioSimulationResult;
  annualBacktests: AnnualBacktestReport[];
  warnings: string[];
  summaryCounts: {
    totalAssets: number;
    buyNow: number;
    nearZone: number;
    waiting: number;
    avoid: number;
    takeProfit: number;
  };
  analyzedAt: string;
}

const STATUS_SORT_ORDER: Record<OpportunityStatus, number> = {
  BUY_NOW: 0,
  NEAR_ZONE: 1,
  WAITING_PULLBACK: 2,
  TAKE_PROFIT: 3,
  AVOID_DOWNTREND: 4,
};

export function getPreviousTwoCalendarYears(latestCandleTimeSec?: number): [number, number] {
  const nowYear = new Date().getUTCFullYear();
  const anchorYear =
    latestCandleTimeSec && Number.isFinite(latestCandleTimeSec)
      ? Math.min(nowYear, new Date(latestCandleTimeSec * 1000).getUTCFullYear())
      : nowYear;
  return [anchorYear - 1, anchorYear - 2];
}

export async function runPortfolioStudyAndSimulation(
  params: PortfolioStudyAndSimulationParams,
): Promise<PortfolioStudyAndSimulationResult> {
  const years: 1 | 2 | 3 = params.years === 1 ? 1 : params.years === 3 ? 3 : 2;
  const rawList =
    params.symbols.length > 0 ? params.symbols : DEFAULT_GLOBAL_UNIVERSE;
  const uniqueSymbols = Array.from(
    new Set(rawList.map((s) => s.trim().toUpperCase()).filter(Boolean)),
  ).slice(0, 15);

  const now = new Date();
  const toDate = now.toISOString().slice(0, 10);

  // Rolling horizon start
  const rollingFromObj = new Date(now);
  rollingFromObj.setUTCFullYear(rollingFromObj.getUTCFullYear() - years);
  const rollingVisibleFromTime = Math.floor(rollingFromObj.getTime() / 1000);

  // Ensure fetched window covers at least Jan 1 of the earliest replay year (e.g. 2024-01-01)
  // so 2026, 2025 & 2024 are simulated cleanly with full 220-bar warmup and ZERO extra HTTP calls.
  const defaultYears = getAnnualReplayYears();
  const earliestYear = Math.min(...defaultYears);
  const earliestYearStart = `${earliestYear}-01-01`;
  const rollingFromStr = rollingFromObj.toISOString().slice(0, 10);
  const fetchFromDate = rollingFromStr < earliestYearStart ? rollingFromStr : earliestYearStart;

  const liveQuotesPromise = fetchLivePricesWithVenue(
    uniqueSymbols.map((sym) => ({ symbol: sym, market: inferSymbolMarket(sym) })),
  ).catch(() => ({} as Record<string, { price: number; venue: string }>));

  const liveFundamentalsPromise = fetchYahooLiveFundamentals(
    uniqueSymbols.filter((sym) => inferSymbolMarket(sym) === "USA"),
  ).catch(() => ({} as Record<string, YahooLiveFundamentals>));

  const simAssets: SimulationAssetInput[] = [];
  const fetchedEntries: Array<{
    symbol: string;
    market: MarketType;
    candles: SimulationAssetInput["candles"];
  }> = [];
  const warnings: string[] = [];

  const BATCH_SIZE = 8;
  for (let i = 0; i < uniqueSymbols.length; i += BATCH_SIZE) {
    const batch = uniqueSymbols.slice(i, i + BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (sym) => {
        const market = inferSymbolMarket(sym);
        try {
          const hist = await fetchHistoricalCandles({
            symbol: sym,
            market,
            timeframe: "1d",
            fromDate: fetchFromDate,
            toDate,
            warmupBars: 220,
          });
          return { symbol: sym, market, hist, err: null as string | null };
        } catch (err) {
          return {
            symbol: sym,
            market,
            hist: null,
            err: err instanceof Error ? err.message : `Sin datos para ${sym}`,
          };
        }
      }),
    );

    for (const item of settled) {
      if (item.err || !item.hist || item.hist.candles.length < 60) {
        warnings.push(`${item.symbol}: ${item.err || "Historial diario insuficiente."}`);
        continue;
      }
      fetchedEntries.push({
        symbol: item.symbol,
        market: item.market,
        candles: item.hist.candles,
      });
      simAssets.push({
        symbol: item.symbol,
        market: item.market,
        candles: item.hist.candles,
      });
    }
  }

  const [liveQuotes, liveFundamentals] = await Promise.all([
    liveQuotesPromise,
    liveFundamentalsPromise,
  ]);

  const opportunities: AssetOpportunityAnalysis[] = [];
  for (const entry of fetchedEntries) {
    const quote = liveQuotes[entry.symbol];
    const analysis = analyzeAssetOpportunity({
      symbol: entry.symbol,
      market: entry.market,
      candles: entry.candles,
      visibleFromTime: rollingVisibleFromTime,
      primaryStrategy: params.investorStrategy,
      livePriceOverride: quote?.price,
      liveVenue: quote?.venue,
      liveFundamentals: liveFundamentals[entry.symbol] ?? null,
    });
    if (analysis) {
      opportunities.push(analysis);
    }
  }

  opportunities.sort((a, b) => {
    const sDiff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
    if (sDiff !== 0) return sDiff;
    return b.opportunityScore - a.opportunityScore;
  });

  const simulation = simulatePortfolioOpportunities({
    assets: simAssets,
    fromTime: rollingVisibleFromTime,
    years,
    initialCapital: params.initialCapital,
    monthlyContributionUsd: params.monthlyContributionUsd,
    investorStrategy: params.investorStrategy,
    riskProfile: params.riskProfile,
    minCashReservePct: params.minCashReservePct,
    allocationPct: params.allocationPct,
    maxOpenPositions: params.maxOpenPositions,
    feePct: params.feePct ?? 0.1,
  });

  // Determine the 3 calendar years from latest available market data (e.g. [2026, 2025, 2024])
  let latestCandleSec = 0;
  for (const a of simAssets) {
    const last = a.candles[a.candles.length - 1]?.time ?? 0;
    if (last > latestCandleSec) latestCandleSec = last;
  }
  const targetYears = latestCandleSec
    ? getAnnualReplayYears(latestCandleSec)
    : defaultYears;

  const annualBacktests = simulateCalendarYears({
    assets: simAssets,
    years: targetYears,
    initialCapital: params.initialCapital,
    monthlyContributionUsd: params.monthlyContributionUsd,
    investorStrategy: params.investorStrategy,
    riskProfile: params.riskProfile,
    minCashReservePct: params.minCashReservePct,
    allocationPct: params.allocationPct,
    maxOpenPositions: params.maxOpenPositions,
    feePct: params.feePct ?? 0.1,
  }).filter((r) =>
    r.isYearToDate ? r.simulation.tradingDays >= 1 : r.simulation.tradingDays >= 20,
  );

  const summaryCounts = {
    totalAssets: opportunities.length,
    buyNow: opportunities.filter((o) => o.status === "BUY_NOW").length,
    nearZone: opportunities.filter((o) => o.status === "NEAR_ZONE").length,
    waiting: opportunities.filter((o) => o.status === "WAITING_PULLBACK").length,
    avoid: opportunities.filter((o) => o.status === "AVOID_DOWNTREND").length,
    takeProfit: opportunities.filter((o) => o.status === "TAKE_PROFIT").length,
  };

  return {
    opportunities,
    simulation,
    annualBacktests,
    warnings: warnings.slice(0, 8),
    summaryCounts,
    analyzedAt: new Date().toISOString(),
  };
}
