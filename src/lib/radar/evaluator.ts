import { computeBacktestMetrics } from "@/lib/backtest/metrics";
import {
  BacktestMetrics,
  BacktestRunResult,
  ChartOverlayLine,
  ChartOverlays,
  EquityPoint,
  SimulatedTrade,
  StrategyConfig,
  TradeExitReason,
} from "@/lib/backtest/types";
import { Candle, MarketType, Timeframe } from "@/lib/types";
import {
  PatternCategory,
  PatternSide,
  RadarIndicatorContext,
  RadarPatternDefinition,
  RADAR_PATTERNS,
  findRadarPattern,
  precomputeRadarContext,
} from "./patterns";

export type QualityGrade = "A+" | "A" | "B" | "C";
export type RecommendedLeverage = 2 | 3 | 5 | 10;

export interface RadarAssetMeta {
  symbol: string;
  market: MarketType;
  timeframe: Timeframe;
  fromDate: string;
  toDate: string;
  source?: string;
  warning?: string;
  livePriceOverride?: number;
  liveVenue?: string;
}

export interface RadarSignal {
  signalKey: string;
  symbol: string;
  market: MarketType;
  timeframe: Timeframe;
  patternId: string;
  patternName: string;
  category: PatternCategory;
  side: PatternSide;
  description: string;
  triggerReason: string;
  signalTime: number; // Unix seconds
  barsAgo: number;
  currentPrice: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  stopLossPct: number;
  takeProfitPct: number;
  riskRewardRatio: number;
  winRatePct: number;
  wilsonWinRatePct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  profitFactor: number;
  netReturnPct: number;
  maxDrawdownPct: number;
  year1WinRatePct: number | null;
  year2WinRatePct: number | null;
  consistentBothYears: boolean;
  signalScore: number; // 0..100
  qualityGrade: QualityGrade;
  recommendedLeverage: RecommendedLeverage;
  liveVenue: string;
  recentOutcomes: Array<"WON" | "LOST">;
  barsTested: number;
  historyDays: number;
  isNew?: boolean;
}

export interface RadarPatternSummary {
  id: string;
  symbol: string;
  market: MarketType;
  timeframe: Timeframe;
  patternId: string;
  patternName: string;
  category: PatternCategory;
  side: PatternSide;
  winRatePct: number;
  wilsonWinRatePct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  profitFactor: number;
  netReturnPct: number;
  maxDrawdownPct: number;
  avgRiskReward: number;
  year1WinRatePct: number | null;
  year2WinRatePct: number | null;
  consistentBothYears: boolean;
  signalScore: number;
  qualityGrade: QualityGrade;
  recommendedLeverage: RecommendedLeverage;
  recentOutcomes: Array<"WON" | "LOST">;
  hasActiveSignal: boolean;
  barsAgo: number | null;
}

export interface PatternEvaluationResult {
  pattern: RadarPatternDefinition;
  metrics: BacktestMetrics;
  wilsonWinRatePct: number;
  year1WinRatePct: number | null;
  year2WinRatePct: number | null;
  consistentBothYears: boolean;
  signalScore: number;
  qualityGrade: QualityGrade;
  recommendedLeverage: RecommendedLeverage;
  trades: SimulatedTrade[];
  equityCurve: EquityPoint[];
  recentOutcomes: Array<"WON" | "LOST">;
  barsTested: number;
  historyDays: number;
  activeSignal: RadarSignal | null;
}

export interface RadarScanFilters {
  minWinRatePct: number;
  minTrades: number;
  minProfitFactor: number;
  maxSignalAgeBars: number;
  sideFilter: "ALL" | "LONG" | "SHORT";
}

/**
 * Wilson Score Interval Lower Bound (default z=1.645 -> 90% confidence).
 * Heavily penalizes tiny sample sizes so 2/2 (100%) never beats 18/20 (90%).
 */
export function computeWilsonLowerBound(
  wins: number,
  total: number,
  z = 1.645,
): number {
  if (total <= 0 || wins <= 0) return 0;
  const p = Math.min(1, wins / total);
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  const lower = Math.max(0, (center - margin) / denom);
  return Math.round(lower * 10000) / 100;
}

/**
 * Computes institutional Signal Quality Score (0..100) and recommends a safe
 * dynamic leverage (`2x | 3x | 5x | 10x`) capped so liquidation stays safely outside SL.
 */
export function computeSignalScoreAndLeverage(params: {
  winRatePct: number;
  wilsonWinRatePct: number;
  profitFactor: number;
  totalTrades: number;
  maxDrawdownPct: number;
  stopLossPct: number;
  consistentBothYears: boolean;
}): {
  signalScore: number;
  qualityGrade: QualityGrade;
  recommendedLeverage: RecommendedLeverage;
} {
  const {
    wilsonWinRatePct,
    profitFactor,
    totalTrades,
    maxDrawdownPct,
    stopLossPct,
    consistentBothYears,
  } = params;

  const wilsonPts = Math.min(35, Math.max(0, ((wilsonWinRatePct - 25) / 45) * 35));
  const pfCapped = Math.min(3.5, Math.max(0, profitFactor >= 999 ? 3.5 : profitFactor));
  const pfPts = Math.min(25, Math.max(0, ((pfCapped - 0.8) / 2.2) * 25));
  const samplePts = Math.min(15, (totalTrades / 25) * 15);
  const ddPts = Math.max(0, 15 - (maxDrawdownPct / 35) * 15);
  const consistencyPts = consistentBothYears ? 10 : 0;

  const signalScore = Math.round(
    Math.min(100, Math.max(0, wilsonPts + pfPts + samplePts + ddPts + consistencyPts)),
  );

  let qualityGrade: QualityGrade = "C";
  let targetLev: RecommendedLeverage = 2;

  if (signalScore >= 76) {
    qualityGrade = "A+";
    targetLev = 10;
  } else if (signalScore >= 62) {
    qualityGrade = "A";
    targetLev = 5;
  } else if (signalScore >= 48) {
    qualityGrade = "B";
    targetLev = 3;
  }

  // Liquidation guardrail: isolated margin liq distance ≈ 90% / leverage.
  // Require liq distance > stopLossPct * 1.25 so normal SL triggers safely before liquidation.
  const maxSafeLev = stopLossPct > 0 ? Math.floor(90 / (stopLossPct * 1.25)) : 10;
  const allowed: RecommendedLeverage[] = [2, 3, 5, 10];
  let recommendedLeverage: RecommendedLeverage = 2;
  for (const l of allowed) {
    if (l <= targetLev && l <= maxSafeLev) {
      recommendedLeverage = l;
    }
  }

  return { signalScore, qualityGrade, recommendedLeverage };
}

function computeDynamicLevels(
  entryPrice: number,
  atrValue: number | null,
  pattern: RadarPatternDefinition,
): { stopLoss: number; takeProfit: number; stopLossPct: number; takeProfitPct: number } {
  const fallbackAtr = entryPrice * 0.015;
  const rawAtr = atrValue !== null && atrValue > 0 ? atrValue : fallbackAtr;

  // Guardrails so SL stays realistic (0.6% .. 14%)
  const rawSlPct = ((rawAtr * pattern.atrSlMult) / entryPrice) * 100;
  const stopLossPct = Math.min(14, Math.max(0.6, rawSlPct));
  const rrRatio = pattern.atrTpMult / pattern.atrSlMult;
  const takeProfitPct = Math.min(30, stopLossPct * rrRatio);

  const stopLoss =
    pattern.side === "LONG"
      ? entryPrice * (1 - stopLossPct / 100)
      : entryPrice * (1 + stopLossPct / 100);
  const takeProfit =
    pattern.side === "LONG"
      ? entryPrice * (1 + takeProfitPct / 100)
      : entryPrice * (1 - takeProfitPct / 100);

  return {
    stopLoss,
    takeProfit,
    stopLossPct: Math.round(stopLossPct * 100) / 100,
    takeProfitPct: Math.round(takeProfitPct * 100) / 100,
  };
}

function computeYearConsistency(
  trades: SimulatedTrade[],
  startSec: number,
  endSec: number,
): {
  year1WinRatePct: number | null;
  year2WinRatePct: number | null;
  consistentBothYears: boolean;
} {
  if (trades.length < 4 || endSec <= startSec) {
    return { year1WinRatePct: null, year2WinRatePct: null, consistentBothYears: false };
  }

  const mid = (startSec + endSec) / 2;
  const y1 = trades.filter((t) => t.entryTime < mid);
  const y2 = trades.filter((t) => t.entryTime >= mid);

  const y1Wr =
    y1.length > 0
      ? Math.round((y1.filter((t) => t.pnlUsd > 0).length / y1.length) * 1000) / 10
      : null;
  const y2Wr =
    y2.length > 0
      ? Math.round((y2.filter((t) => t.pnlUsd > 0).length / y2.length) * 1000) / 10
      : null;

  const consistentBothYears =
    y1.length >= 2 &&
    y2.length >= 2 &&
    y1Wr !== null &&
    y2Wr !== null &&
    y1Wr >= 50 &&
    y2Wr >= 50;

  return { year1WinRatePct: y1Wr, year2WinRatePct: y2Wr, consistentBothYears };
}

export function evaluatePatternOnAsset(
  candles: Candle[],
  visibleFromTime: number,
  ctx: RadarIndicatorContext,
  pattern: RadarPatternDefinition,
  meta: RadarAssetMeta,
  options: {
    initialCapital?: number;
    feePct?: number;
    maxSignalAgeBars?: number;
  } = {},
): PatternEvaluationResult {
  const initialCapital = options.initialCapital ?? 1000;
  const feePct = options.feePct ?? 0.1;
  const feeRate = feePct / 100;
  const maxSignalAgeBars = options.maxSignalAgeBars ?? 2;

  let startIdx = candles.findIndex((c) => c.time >= visibleFromTime);
  if (startIdx === -1) startIdx = 0;

  const lastIdx = candles.length - 1;
  const barsTested = Math.max(0, candles.length - startIdx);
  const historyDays =
    barsTested > 1
      ? Math.max(1, Math.round((candles[lastIdx].time - candles[startIdx].time) / 86400))
      : 0;

  let cash = initialCapital;
  let peakEquity = initialCapital;

  interface OpenPos {
    entryTime: number;
    entryPrice: number;
    quantity: number;
    notionalUsd: number;
    allocatedCash: number;
    entryFeeUsd: number;
    stopLossPrice: number;
    takeProfitPrice: number;
    triggerReason: string;
  }

  let openPos: OpenPos | null = null;
  const trades: SimulatedTrade[] = [];
  const equityCurve: EquityPoint[] = [];

  const bhEntryPrice = candles[startIdx]?.open ?? 1;
  const bhQty = bhEntryPrice > 0 ? (initialCapital / (1 + feeRate)) / bhEntryPrice : 0;

  const closePos = (
    pos: OpenPos,
    exitTime: number,
    exitPrice: number,
    exitReason: TradeExitReason,
  ) => {
    const exitNotional = pos.quantity * exitPrice;
    const exitFeeUsd = exitNotional * feeRate;
    const grossPnl =
      pattern.side === "LONG"
        ? (exitPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - exitPrice) * pos.quantity;
    const totalFeeUsd = pos.entryFeeUsd + exitFeeUsd;
    const netPnlUsd = grossPnl - totalFeeUsd;
    cash += pos.allocatedCash + netPnlUsd;

    trades.push({
      tradeIndex: trades.length + 1,
      side: pattern.side,
      entryTime: pos.entryTime,
      exitTime,
      entryPrice: pos.entryPrice,
      exitPrice,
      quantity: pos.quantity,
      positionUsd: pos.notionalUsd,
      stopLossPrice: pos.stopLossPrice,
      takeProfitPrice: pos.takeProfitPrice,
      feeUsd: totalFeeUsd,
      pnlUsd: netPnlUsd,
      pnlPct: pos.allocatedCash > 0 ? (netPnlUsd / pos.allocatedCash) * 100 : 0,
      equityAfter: cash,
      exitReason,
      triggerReasons: [pos.triggerReason],
    });
  };

  for (let i = startIdx; i <= lastIdx; i++) {
    const bar = candles[i];
    let closedThisBar = false;

    if (openPos) {
      if (pattern.side === "LONG") {
        if (bar.low <= openPos.stopLossPrice) {
          closePos(openPos, bar.time, Math.min(bar.open, openPos.stopLossPrice), "SL");
          openPos = null;
          closedThisBar = true;
        } else if (bar.high >= openPos.takeProfitPrice) {
          closePos(openPos, bar.time, Math.max(bar.open, openPos.takeProfitPrice), "TP");
          openPos = null;
          closedThisBar = true;
        }
      } else {
        if (bar.high >= openPos.stopLossPrice) {
          closePos(openPos, bar.time, Math.max(bar.open, openPos.stopLossPrice), "SL");
          openPos = null;
          closedThisBar = true;
        } else if (bar.low <= openPos.takeProfitPrice) {
          closePos(openPos, bar.time, Math.min(bar.open, openPos.takeProfitPrice), "TP");
          openPos = null;
          closedThisBar = true;
        }
      }
    }

    if (!openPos && !closedThisBar && i < lastIdx && cash > 0) {
      const reason = pattern.evaluate(i, candles, ctx);
      if (reason && bar.close > 0) {
        const allocatedCash = cash;
        const notionalUsd = allocatedCash / (1 + feeRate);
        const entryFeeUsd = allocatedCash - notionalUsd;
        const quantity = notionalUsd / bar.close;
        const { stopLoss, takeProfit } = computeDynamicLevels(bar.close, ctx.atr14[i], pattern);

        cash = 0;
        openPos = {
          entryTime: bar.time,
          entryPrice: bar.close,
          quantity,
          notionalUsd,
          allocatedCash,
          entryFeeUsd,
          stopLossPrice: stopLoss,
          takeProfitPrice: takeProfit,
          triggerReason: reason,
        };
      }
    }

    if (i === lastIdx && openPos) {
      closePos(openPos, bar.time, bar.close, "END_OF_DATA");
      openPos = null;
    }

    const eq = openPos
      ? Math.max(
          0,
          cash +
            openPos.allocatedCash -
            openPos.entryFeeUsd +
            (pattern.side === "LONG"
              ? (bar.close - openPos.entryPrice) * openPos.quantity
              : (openPos.entryPrice - bar.close) * openPos.quantity) -
            openPos.quantity * bar.close * feeRate,
        )
      : cash;

    if (eq > peakEquity) peakEquity = eq;
    const drawdownPct = peakEquity > 0 ? ((eq - peakEquity) / peakEquity) * 100 : 0;
    const bhNet = bhQty * bar.close * (1 - feeRate);

    equityCurve.push({
      time: bar.time,
      equity: eq,
      buyAndHold: bhNet,
      drawdownPct,
    });
  }

  const lastClose = meta.livePriceOverride ?? candles[lastIdx]?.close ?? 0;
  const buyAndHoldFinalUsd = bhQty * (candles[lastIdx]?.close ?? 0) * (1 - feeRate);
  const metrics = computeBacktestMetrics({
    initialCapital,
    finalCapital: cash,
    buyAndHoldFinalUsd,
    trades,
    equityCurve,
  });

  const closedOnly = trades.filter((t) => t.exitReason !== "END_OF_DATA");
  const wilsonWinRatePct = computeWilsonLowerBound(
    metrics.winningTrades,
    metrics.totalTrades,
  );
  const recentOutcomes: Array<"WON" | "LOST"> = closedOnly
    .slice(-5)
    .map((t) => (t.pnlUsd > 0 ? "WON" : "LOST"));

  const { year1WinRatePct, year2WinRatePct, consistentBothYears } = computeYearConsistency(
    closedOnly,
    candles[startIdx]?.time ?? 0,
    candles[lastIdx]?.time ?? 0,
  );

  // Representative SL% using latest ATR for ranking patterns even without an active signal
  const latestLevels = computeDynamicLevels(lastClose || 1, ctx.atr14[lastIdx], pattern);
  const baseScore = computeSignalScoreAndLeverage({
    winRatePct: metrics.winRatePct,
    wilsonWinRatePct,
    profitFactor: metrics.profitFactor,
    totalTrades: metrics.totalTrades,
    maxDrawdownPct: metrics.maxDrawdownPct,
    stopLossPct: latestLevels.stopLossPct,
    consistentBothYears,
  });

  // Live signal check across [lastIdx - maxSignalAgeBars .. lastIdx]
  let activeSignal: RadarSignal | null = null;
  const scanStart = Math.max(startIdx, lastIdx - maxSignalAgeBars);
  for (let k = lastIdx; k >= scanStart; k--) {
    const reason = pattern.evaluate(k, candles, ctx);
    if (!reason) continue;

    const entryPrice = candles[k].close;
    const { stopLoss, takeProfit, stopLossPct, takeProfitPct } = computeDynamicLevels(
      entryPrice,
      ctx.atr14[k],
      pattern,
    );

    let alreadyResolved = false;
    for (let j = k + 1; j <= lastIdx; j++) {
      if (pattern.side === "LONG") {
        if (candles[j].low <= stopLoss || candles[j].high >= takeProfit) {
          alreadyResolved = true;
          break;
        }
      } else {
        if (candles[j].high >= stopLoss || candles[j].low <= takeProfit) {
          alreadyResolved = true;
          break;
        }
      }
    }
    if (alreadyResolved) continue;

    const rr =
      stopLossPct > 0 ? Math.round((takeProfitPct / stopLossPct) * 100) / 100 : 0;

    const sigScore = computeSignalScoreAndLeverage({
      winRatePct: metrics.winRatePct,
      wilsonWinRatePct,
      profitFactor: metrics.profitFactor,
      totalTrades: metrics.totalTrades,
      maxDrawdownPct: metrics.maxDrawdownPct,
      stopLossPct,
      consistentBothYears,
    });

    activeSignal = {
      signalKey: `${meta.market}:${meta.symbol}:${meta.timeframe}:${pattern.id}:${candles[k].time}`,
      symbol: meta.symbol,
      market: meta.market,
      timeframe: meta.timeframe,
      patternId: pattern.id,
      patternName: pattern.name,
      category: pattern.category,
      side: pattern.side,
      description: pattern.description,
      triggerReason: reason,
      signalTime: candles[k].time,
      barsAgo: lastIdx - k,
      currentPrice: lastClose,
      entryPrice,
      stopLoss,
      takeProfit,
      stopLossPct,
      takeProfitPct,
      riskRewardRatio: rr,
      winRatePct: metrics.winRatePct,
      wilsonWinRatePct,
      totalTrades: metrics.totalTrades,
      winningTrades: metrics.winningTrades,
      losingTrades: metrics.losingTrades,
      profitFactor: metrics.profitFactor,
      netReturnPct: metrics.netReturnPct,
      maxDrawdownPct: metrics.maxDrawdownPct,
      year1WinRatePct,
      year2WinRatePct,
      consistentBothYears,
      signalScore: sigScore.signalScore,
      qualityGrade: sigScore.qualityGrade,
      recommendedLeverage: sigScore.recommendedLeverage,
      liveVenue:
        meta.liveVenue ?? (meta.market === "CRYPTO" ? "BINANCE_24_7" : "YAHOO_MARKET"),
      recentOutcomes,
      barsTested,
      historyDays,
    };
    break;
  }

  return {
    pattern,
    metrics,
    wilsonWinRatePct,
    year1WinRatePct,
    year2WinRatePct,
    consistentBothYears,
    signalScore: baseScore.signalScore,
    qualityGrade: baseScore.qualityGrade,
    recommendedLeverage: baseScore.recommendedLeverage,
    trades,
    equityCurve,
    recentOutcomes,
    barsTested,
    historyDays,
    activeSignal,
  };
}

export function scanAssetPatterns(
  candles: Candle[],
  visibleFromTime: number,
  meta: RadarAssetMeta,
  filters: RadarScanFilters,
): { activeSignals: RadarSignal[]; topPatterns: RadarPatternSummary[] } {
  if (candles.length < 60) {
    return { activeSignals: [], topPatterns: [] };
  }

  const ctx = precomputeRadarContext(candles);
  const activeSignals: RadarSignal[] = [];
  const topPatterns: RadarPatternSummary[] = [];

  for (const pattern of RADAR_PATTERNS) {
    if (filters.sideFilter !== "ALL" && pattern.side !== filters.sideFilter) {
      continue;
    }

    const res = evaluatePatternOnAsset(candles, visibleFromTime, ctx, pattern, meta, {
      maxSignalAgeBars: filters.maxSignalAgeBars,
    });

    if (res.metrics.totalTrades >= filters.minTrades) {
      topPatterns.push({
        id: `${meta.symbol}-${meta.timeframe}-${pattern.id}`,
        symbol: meta.symbol,
        market: meta.market,
        timeframe: meta.timeframe,
        patternId: pattern.id,
        patternName: pattern.name,
        category: pattern.category,
        side: pattern.side,
        winRatePct: res.metrics.winRatePct,
        wilsonWinRatePct: res.wilsonWinRatePct,
        totalTrades: res.metrics.totalTrades,
        winningTrades: res.metrics.winningTrades,
        losingTrades: res.metrics.losingTrades,
        profitFactor: res.metrics.profitFactor,
        netReturnPct: res.metrics.netReturnPct,
        maxDrawdownPct: res.metrics.maxDrawdownPct,
        avgRiskReward: res.metrics.avgRiskReward,
        year1WinRatePct: res.year1WinRatePct,
        year2WinRatePct: res.year2WinRatePct,
        consistentBothYears: res.consistentBothYears,
        signalScore: res.signalScore,
        qualityGrade: res.qualityGrade,
        recommendedLeverage: res.recommendedLeverage,
        recentOutcomes: res.recentOutcomes,
        hasActiveSignal: res.activeSignal !== null,
        barsAgo: res.activeSignal?.barsAgo ?? null,
      });
    }

    if (
      res.activeSignal &&
      res.metrics.totalTrades >= filters.minTrades &&
      res.metrics.winRatePct >= filters.minWinRatePct &&
      res.metrics.profitFactor >= filters.minProfitFactor
    ) {
      activeSignals.push(res.activeSignal);
    }
  }

  return { activeSignals, topPatterns };
}

function seriesToPoints(
  candles: Candle[],
  values: Array<number | null>,
): Array<{ time: number; value: number }> {
  const pts: Array<{ time: number; value: number }> = [];
  for (let i = 0; i < candles.length; i++) {
    const v = values[i];
    if (v !== null && Number.isFinite(v)) {
      pts.push({ time: candles[i].time, value: v });
    }
  }
  return pts;
}

export function auditPatternBacktest(
  candles: Candle[],
  visibleFromTime: number,
  meta: RadarAssetMeta,
  patternId: string,
): BacktestRunResult {
  const pattern = findRadarPattern(patternId);
  if (!pattern) {
    throw new Error(`Patrón '${patternId}' no encontrado en el catálogo del Radar.`);
  }

  const ctx = precomputeRadarContext(candles);
  const evalRes = evaluatePatternOnAsset(candles, visibleFromTime, ctx, pattern, meta, {
    initialCapital: 1000,
    feePct: 0.1,
    maxSignalAgeBars: 2,
  });

  const movingAverages: ChartOverlayLine[] = [
    { id: "EMA_20", label: "EMA 20", color: "#38bdf8", points: seriesToPoints(candles, ctx.ema20) },
    { id: "EMA_50", label: "EMA 50", color: "#f59e0b", points: seriesToPoints(candles, ctx.ema50) },
    { id: "EMA_200", label: "EMA 200", color: "#a78bfa", points: seriesToPoints(candles, ctx.ema200) },
  ];

  const lastPivot = ctx.pivots5[ctx.pivots5.length - 1];
  const overlays: ChartOverlays = {
    movingAverages,
    supportLevels: lastPivot ? lastPivot.supports.slice(-3) : [],
    resistanceLevels: lastPivot ? lastPivot.resistances.slice(-3) : [],
  };

  const configSnapshot: StrategyConfig = {
    name: `[Radar] ${pattern.name}`,
    symbol: meta.symbol,
    market: meta.market,
    timeframe: meta.timeframe,
    fromDate: meta.fromDate,
    toDate: meta.toDate,
    initialCapital: 1000,
    positionSizePct: 100,
    feePct: 0.1,
    longEnabled: pattern.side === "LONG",
    longLogic: "AND",
    longRules: [],
    shortEnabled: pattern.side === "SHORT",
    shortLogic: "AND",
    shortRules: [],
    stopLossPct: evalRes.activeSignal?.stopLossPct ?? 2.5,
    takeProfitPct: evalRes.activeSignal?.takeProfitPct ?? 4.5,
    trailingStop: false,
    trailingPct: 2.0,
  };

  return {
    symbol: meta.symbol,
    market: meta.market,
    timeframe: meta.timeframe,
    fromDate: meta.fromDate,
    toDate: meta.toDate,
    barsTested: evalRes.barsTested,
    warmupCount: Math.max(0, candles.length - evalRes.barsTested),
    source: meta.source,
    warning: meta.warning,
    configSnapshot,
    metrics: evalRes.metrics,
    trades: evalRes.trades,
    equityCurve: evalRes.equityCurve,
    overlays,
    executedAt: new Date().toISOString(),
  };
}
