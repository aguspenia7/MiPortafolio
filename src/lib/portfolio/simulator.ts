import {
  AssetClass,
  InvestorStrategyId,
  RiskProfile,
  classifyAssetType,
} from "@/lib/paper/presets";
import { RADAR_PATTERNS } from "@/lib/radar/patterns";
import { Candle, MarketType } from "@/lib/types";
import {
  ExtendedOpportunityContext,
  evaluateStrategyAtBar,
  precomputeOpportunityContext,
} from "./opportunities";

export interface SimulationAssetInput {
  symbol: string;
  market: MarketType;
  candles: Candle[];
}

export interface PortfolioSimulationInput {
  assets: SimulationAssetInput[];
  fromTime: number; // Unix seconds
  toTime?: number; // Unix seconds — strict causal cutoff (candles > toTime are physically discarded)
  years: number;
  initialCapital: number;
  investorStrategy: InvestorStrategyId;
  riskProfile: RiskProfile | string;
  minCashReservePct: number;
  allocationPct: number;
  maxOpenPositions: number;
  feePct?: number;
}

export interface AnnualBacktestReport {
  year: number;
  initialCapital: number;
  simulation: PortfolioSimulationResult;
}

export interface SimulationEquityPoint {
  time: number;
  date: string;
  strategyEquity: number;
  buyAndHoldEquity: number;
  cashUsd: number;
  cashPct: number;
  drawdownPct: number;
  buyAndHoldDrawdownPct: number;
  openPositions: number;
}

export interface SimulatedPortfolioTrade {
  symbol: string;
  assetClass: AssetClass;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  investedUsd: number;
  pnlUsd: number;
  pnlPct: number;
  holdingDays: number;
  entryReason: string;
  exitReason: "TP" | "SL" | "TRAILING_SL" | "STRATEGY_EXIT" | "YEAR_END" | "END_OF_DATA";
}

export interface SimulatedAssetBreakdown {
  symbol: string;
  assetClass: AssetClass;
  trades: number;
  wins: number;
  winRatePct: number;
  netPnlUsd: number;
  avgPnlPct: number;
}

export interface PortfolioSimulationResult {
  years: number;
  fromDate: string;
  toDate: string;
  assetsSimulated: string[];
  tradingDays: number;
  strategy: {
    finalEquity: number;
    netReturnUsd: number;
    netReturnPct: number;
    cagrPct: number;
    maxDrawdownPct: number;
    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRatePct: number;
    profitFactor: number;
    avgCashPct: number;
    daysAbove50CashPct: number;
    riskAdjustedRatio: number;
  };
  buyAndHold: {
    finalEquity: number;
    netReturnUsd: number;
    netReturnPct: number;
    cagrPct: number;
    maxDrawdownPct: number;
  };
  alphaPct: number;
  drawdownReductionPct: number;
  equityCurve: SimulationEquityPoint[];
  trades: SimulatedPortfolioTrade[];
  perAssetStats: SimulatedAssetBreakdown[];
}

interface PreparedAsset {
  symbol: string;
  market: MarketType;
  assetClass: AssetClass;
  candles: Candle[];
  ctx: ExtendedOpportunityContext;
  timeToIdx: Map<number, number>;
  firstVisibleIdx: number;
  bhShares: number;
  bhInitialClose: number;
}

interface OpenSimPosition {
  symbol: string;
  assetClass: AssetClass;
  entryTime: number;
  entryDate: string;
  entryPrice: number;
  shares: number;
  allocatedUsd: number;
  entryFeeUsd: number;
  stopLoss: number;
  initialStopLoss: number;
  takeProfit: number;
  highestClose: number;
  entryReason: string;
}

const KEY_LONG_PATTERNS = RADAR_PATTERNS.filter((p) =>
  p.side === "LONG" &&
  [
    "sr_support_bounce_long",
    "trend_rsi_pullback_long",
    "bb_lower_reversion_long",
    "ema_cross_20_50_long",
    "ttm_squeeze_breakout_long",
    "donchian_breakout_long",
    "zscore_mean_reversion_long",
  ].includes(p.id),
);

function dateStr(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function downsampleCurve(
  points: SimulationEquityPoint[],
  maxPoints = 260,
): SimulationEquityPoint[] {
  if (points.length <= maxPoints) return points;
  const out: SimulationEquityPoint[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    const idx = i === maxPoints - 1 ? points.length - 1 : Math.round(i * step);
    out.push(points[idx]);
  }
  return out;
}

/**
 * Strictly causal day-by-day multi-asset portfolio simulation.
 * Starts 100% in cash, enforces `minCashReservePct`, buys ONLY on validated opportunities,
 * and compares directly against equal-weight Buy & Hold deployed on Day 1.
 */
export function simulatePortfolioOpportunities(
  input: PortfolioSimulationInput,
): PortfolioSimulationResult {
  const {
    fromTime,
    toTime,
    years,
    initialCapital,
    investorStrategy,
    minCashReservePct,
    allocationPct,
    maxOpenPositions,
  } = input;
  const feeRate = (input.feePct ?? 0.1) / 100;
  const safeReservePct = Math.max(0, Math.min(80, minCashReservePct));
  const safeAllocPct = Math.max(5, Math.min(50, allocationPct));
  const safeMaxOpen = Math.max(1, Math.min(15, maxOpenPositions));

  // STRICT CAUSAL CUTOFF: physically discard any candle after `toTime` BEFORE computing indicators!
  const fromDay = Math.floor(fromTime / 86_400) * 86_400;
  const toDay = toTime !== undefined ? Math.floor(toTime / 86_400) * 86_400 : Infinity;

  const validInputs = input.assets
    .map((a) => ({
      ...a,
      candles: toTime !== undefined ? a.candles.filter((c) => c.time <= toTime) : a.candles,
    }))
    .filter(
      (a) =>
        a.candles.length >= 60 &&
        a.candles.some((c) => c.time >= fromTime),
    );

  if (validInputs.length === 0) {
    const fallbackEnd = toTime !== undefined ? dateStr(toTime) : dateStr(Math.floor(Date.now() / 1000));
    return {
      years,
      fromDate: dateStr(fromTime),
      toDate: fallbackEnd,
      assetsSimulated: [],
      tradingDays: 0,
      strategy: {
        finalEquity: initialCapital,
        netReturnUsd: 0,
        netReturnPct: 0,
        cagrPct: 0,
        maxDrawdownPct: 0,
        totalTrades: 0,
        winningTrades: 0,
        losingTrades: 0,
        winRatePct: 0,
        profitFactor: 0,
        avgCashPct: 100,
        daysAbove50CashPct: 100,
        riskAdjustedRatio: 0,
      },
      buyAndHold: {
        finalEquity: initialCapital,
        netReturnUsd: 0,
        netReturnPct: 0,
        cagrPct: 0,
        maxDrawdownPct: 0,
      },
      alphaPct: 0,
      drawdownReductionPct: 0,
      equityCurve: [],
      trades: [],
      perAssetStats: [],
    };
  }

  const perAssetBhCapital = initialCapital / validInputs.length;
  const prepared: PreparedAsset[] = validInputs.map((a) => {
    const ctx = precomputeOpportunityContext(a.candles);
    const timeToIdx = new Map<number, number>();
    let firstVisibleIdx = -1;

    for (let i = 0; i < a.candles.length; i++) {
      // Normalize daily timestamp to UTC day bucket for clean multi-asset alignment
      const dayTs = Math.floor(a.candles[i].time / 86_400) * 86_400;
      timeToIdx.set(dayTs, i);
      if (firstVisibleIdx === -1 && a.candles[i].time >= fromTime) {
        firstVisibleIdx = i;
      }
    }
    if (firstVisibleIdx === -1) firstVisibleIdx = Math.max(0, a.candles.length - 1);

    const bhInitialClose = a.candles[firstVisibleIdx].close;
    const bhNetBudget = perAssetBhCapital / (1 + feeRate);
    const bhShares = bhInitialClose > 0 ? bhNetBudget / bhInitialClose : 0;

    return {
      symbol: a.symbol.toUpperCase(),
      market: a.market,
      assetClass: classifyAssetType(a.symbol, a.market),
      candles: a.candles,
      ctx,
      timeToIdx,
      firstVisibleIdx,
      bhShares,
      bhInitialClose,
    };
  });

  // Build unified sorted UTC daily timeline strictly within [fromDay, toDay]
  const daySet = new Set<number>();
  for (const p of prepared) {
    for (let i = p.firstVisibleIdx; i < p.candles.length; i++) {
      const dayTs = Math.floor(p.candles[i].time / 86_400) * 86_400;
      if (dayTs >= fromDay && dayTs <= toDay) {
        daySet.add(dayTs);
      }
    }
  }
  const timeline = Array.from(daySet).sort((a, b) => a - b);

  let cash = initialCapital;
  const openMap = new Map<string, OpenSimPosition>();
  const lastKnownClose = new Map<string, number>();
  for (const p of prepared) {
    lastKnownClose.set(p.symbol, p.bhInitialClose);
  }

  const trades: SimulatedPortfolioTrade[] = [];
  const curve: SimulationEquityPoint[] = [];
  let peakStrategy = initialCapital;
  let maxStrategyDd = 0;
  let peakBh = initialCapital;
  let maxBhDd = 0;
  let cashPctSum = 0;
  let daysAbove50Cash = 0;

  const closeSimPosition = (
    pos: OpenSimPosition,
    exitTime: number,
    exitPrice: number,
    exitReason: SimulatedPortfolioTrade["exitReason"],
  ) => {
    const exitNotional = pos.shares * exitPrice;
    const exitFee = exitNotional * feeRate;
    const grossPnl = (exitPrice - pos.entryPrice) * pos.shares;
    const netPnl = grossPnl - pos.entryFeeUsd - exitFee;
    cash += Math.max(0, pos.allocatedUsd + netPnl);

    const holdingDays = Math.max(1, Math.round((exitTime - pos.entryTime) / 86_400));
    trades.push({
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      entryDate: pos.entryDate,
      exitDate: dateStr(exitTime),
      entryPrice: round2(pos.entryPrice),
      exitPrice: round2(exitPrice),
      investedUsd: round2(pos.allocatedUsd),
      pnlUsd: round2(netPnl),
      pnlPct: pos.allocatedUsd > 0 ? round2((netPnl / pos.allocatedUsd) * 100) : 0,
      holdingDays,
      entryReason: pos.entryReason,
      exitReason,
    });
    openMap.delete(pos.symbol);
  };

  for (let d = 0; d < timeline.length; d++) {
    const dayTs = timeline[d];
    const isLastDay = d === timeline.length - 1;

    // 1) Update closes & manage open positions (SL strictly before TP)
    const closedToday = new Set<string>();
    for (const p of prepared) {
      const idx = p.timeToIdx.get(dayTs);
      if (idx === undefined) continue;
      const bar = p.candles[idx];
      lastKnownClose.set(p.symbol, bar.close);

      const pos = openMap.get(p.symbol);
      if (!pos) continue;

      if (bar.close > pos.highestClose) {
        pos.highestClose = bar.close;
      }

      // Check Stop Loss first (conservative)
      if (bar.low <= pos.stopLoss) {
        const fill = Math.min(bar.open, pos.stopLoss);
        const reason = pos.stopLoss > pos.initialStopLoss ? "TRAILING_SL" : "SL";
        closeSimPosition(pos, dayTs, fill, reason);
        closedToday.add(p.symbol);
        continue;
      }

      // Check Take Profit
      if (bar.high >= pos.takeProfit) {
        const fill = Math.max(bar.open, pos.takeProfit);
        closeSimPosition(pos, dayTs, fill, "TP");
        closedToday.add(p.symbol);
        continue;
      }

      // Move SL up to breakeven + buffer once price advances +1.4R
      const initialRisk = pos.entryPrice - pos.initialStopLoss;
      if (initialRisk > 0 && pos.highestClose >= pos.entryPrice + initialRisk * 1.4) {
        const trailCandidate = pos.entryPrice + initialRisk * 0.25;
        if (trailCandidate > pos.stopLoss) pos.stopLoss = trailCandidate;
      }

      // Strategy-level exit (extreme overbought near resistance or structural trend breakdown)
      if (!isLastDay && idx >= 60) {
        const ev = evaluateStrategyAtBar(idx, p.candles, p.ctx, p.assetClass, investorStrategy);
        const holdingDays = (dayTs - pos.entryTime) / 86_400;
        if (ev.shouldSell && holdingDays >= 5) {
          closeSimPosition(pos, dayTs, bar.close, "STRATEGY_EXIT");
          closedToday.add(p.symbol);
        }
      }
    }

    // 2) Close open positions on final day for fair end-of-period accounting
    if (isLastDay) {
      const eodReason: SimulatedPortfolioTrade["exitReason"] =
        toTime !== undefined ? "YEAR_END" : "END_OF_DATA";
      for (const pos of Array.from(openMap.values())) {
        const closePx = lastKnownClose.get(pos.symbol) ?? pos.entryPrice;
        closeSimPosition(pos, dayTs, closePx, eodReason);
      }
    }

    // Compute current equity BEFORE deciding new entries
    let openValue = 0;
    for (const pos of openMap.values()) {
      const mark = lastKnownClose.get(pos.symbol) ?? pos.entryPrice;
      const gross = (mark - pos.entryPrice) * pos.shares;
      const estExitFee = pos.shares * mark * feeRate;
      openValue += Math.max(0, pos.allocatedUsd + gross - pos.entryFeeUsd - estExitFee);
    }
    const equityBeforeBuy = cash + openValue;

    // 3) Evaluate new entries ONLY when cash reserve allows and opportunity is genuine
    if (!isLastDay && openMap.size < safeMaxOpen) {
      const minCashRequired = equityBeforeBuy * (safeReservePct / 100);
      let deployableCash = Math.max(0, cash - minCashRequired);

      if (deployableCash >= 50) {
        const candidates: Array<{
          asset: PreparedAsset;
          price: number;
          score: number;
          stopLoss: number;
          takeProfit: number;
          reason: string;
        }> = [];

        for (const p of prepared) {
          if (openMap.has(p.symbol) || closedToday.has(p.symbol)) continue;
          const idx = p.timeToIdx.get(dayTs);
          if (idx === undefined || idx < 60) continue;

          const bar = p.candles[idx];
          const ev = evaluateStrategyAtBar(idx, p.candles, p.ctx, p.assetClass, investorStrategy);

          let matchedPatternName: string | null = null;
          if (!ev.shouldBuy && ev.status !== "TAKE_PROFIT" && ev.status !== "AVOID_DOWNTREND") {
            const rsi = p.ctx.rsi14[idx] ?? 50;
            if (rsi <= 60) {
              for (const pat of KEY_LONG_PATTERNS) {
                const hit = pat.evaluate(idx, p.candles, p.ctx);
                if (hit) {
                  matchedPatternName = pat.name;
                  break;
                }
              }
            }
          }

          if (ev.shouldBuy || matchedPatternName) {
            const score = ev.shouldBuy ? ev.score : Math.max(ev.score, 62);
            const reason = matchedPatternName
              ? `Patrón: ${matchedPatternName}`
              : `${ev.anchorLabel} (${investorStrategy === "BALANCED_QUANT" ? "Quant" : ev.primaryLabel.split(" ")[0]})`;

            candidates.push({
              asset: p,
              price: bar.close,
              score,
              stopLoss: ev.stopLossPrice < bar.close * 0.99 ? ev.stopLossPrice : bar.close * (p.assetClass === "BOND" ? 0.96 : 0.92),
              takeProfit: ev.targetSellPrice > bar.close * 1.03 ? ev.targetSellPrice : bar.close * (p.assetClass === "BOND" ? 1.08 : 1.18),
              reason,
            });
          }
        }

        candidates.sort((a, b) => b.score - a.score);
        // Scale in gradually: max 2 entries per day so we never dump all liquidity on one candle
        const slotsAvailable = Math.min(2, safeMaxOpen - openMap.size);

        for (let c = 0; c < Math.min(slotsAvailable, candidates.length); c++) {
          const cand = candidates[c];
          const targetTicket = equityBeforeBuy * (safeAllocPct / 100);
          const alloc = round2(Math.min(deployableCash, targetTicket));
          if (alloc < 50) break;

          const notional = alloc / (1 + feeRate);
          const entryFee = alloc - notional;
          const shares = notional / cand.price;

          cash -= alloc;
          deployableCash -= alloc;

          openMap.set(cand.asset.symbol, {
            symbol: cand.asset.symbol,
            assetClass: cand.asset.assetClass,
            entryTime: dayTs,
            entryDate: dateStr(dayTs),
            entryPrice: cand.price,
            shares,
            allocatedUsd: alloc,
            entryFeeUsd: entryFee,
            stopLoss: cand.stopLoss,
            initialStopLoss: cand.stopLoss,
            takeProfit: cand.takeProfit,
            highestClose: cand.price,
            entryReason: cand.reason,
          });
        }
      }
    }

    // 4) Record daily mark-to-market equity curve vs Buy & Hold
    let finalOpenValue = 0;
    for (const pos of openMap.values()) {
      const mark = lastKnownClose.get(pos.symbol) ?? pos.entryPrice;
      const gross = (mark - pos.entryPrice) * pos.shares;
      const estExitFee = pos.shares * mark * feeRate;
      finalOpenValue += Math.max(0, pos.allocatedUsd + gross - pos.entryFeeUsd - estExitFee);
    }
    const strategyEquity = cash + finalOpenValue;
    if (strategyEquity > peakStrategy) peakStrategy = strategyEquity;
    const ddPct = peakStrategy > 0 ? ((peakStrategy - strategyEquity) / peakStrategy) * 100 : 0;
    if (ddPct > maxStrategyDd) maxStrategyDd = ddPct;

    let bhEquity = 0;
    for (const p of prepared) {
      const mark = lastKnownClose.get(p.symbol) ?? p.bhInitialClose;
      bhEquity += p.bhShares * mark * (isLastDay ? 1 - feeRate : 1);
    }
    if (bhEquity > peakBh) peakBh = bhEquity;
    const bhDdPct = peakBh > 0 ? ((peakBh - bhEquity) / peakBh) * 100 : 0;
    if (bhDdPct > maxBhDd) maxBhDd = bhDdPct;

    const cashPct = strategyEquity > 0 ? (cash / strategyEquity) * 100 : 100;
    cashPctSum += cashPct;
    if (cashPct >= 50) daysAbove50Cash++;

    curve.push({
      time: dayTs,
      date: dateStr(dayTs),
      strategyEquity: round2(strategyEquity),
      buyAndHoldEquity: round2(bhEquity),
      cashUsd: round2(cash),
      cashPct: round2(cashPct),
      drawdownPct: round2(ddPct),
      buyAndHoldDrawdownPct: round2(bhDdPct),
      openPositions: openMap.size,
    });
  }

  const finalPoint = curve[curve.length - 1];
  const finalStrategy = finalPoint?.strategyEquity ?? initialCapital;
  const finalBh = finalPoint?.buyAndHoldEquity ?? initialCapital;
  const netReturnUsd = round2(finalStrategy - initialCapital);
  const netReturnPct = round2(((finalStrategy - initialCapital) / initialCapital) * 100);
  const bhReturnUsd = round2(finalBh - initialCapital);
  const bhReturnPct = round2(((finalBh - initialCapital) / initialCapital) * 100);

  const spanYears =
    timeline.length >= 2
      ? Math.max(0.1, (timeline[timeline.length - 1] - timeline[0]) / (365.25 * 86_400))
      : years;

  const strategyCagr =
    finalStrategy > 0 ? round2((Math.pow(finalStrategy / initialCapital, 1 / spanYears) - 1) * 100) : -100;
  const bhCagr =
    finalBh > 0 ? round2((Math.pow(finalBh / initialCapital, 1 / spanYears) - 1) * 100) : -100;

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  const perAssetMap = new Map<
    string,
    { assetClass: AssetClass; trades: number; wins: number; netPnlUsd: number; pctSum: number }
  >();

  for (const t of trades) {
    if (t.pnlUsd > 0) {
      wins++;
      grossProfit += t.pnlUsd;
    } else if (t.pnlUsd < 0) {
      grossLoss += Math.abs(t.pnlUsd);
    }
    const existing = perAssetMap.get(t.symbol) ?? {
      assetClass: t.assetClass,
      trades: 0,
      wins: 0,
      netPnlUsd: 0,
      pctSum: 0,
    };
    existing.trades++;
    if (t.pnlUsd > 0) existing.wins++;
    existing.netPnlUsd += t.pnlUsd;
    existing.pctSum += t.pnlPct;
    perAssetMap.set(t.symbol, existing);
  }

  const totalTrades = trades.length;
  const winRatePct = totalTrades > 0 ? round2((wins / totalTrades) * 100) : 0;
  const profitFactor =
    grossLoss > 0
      ? round2(grossProfit / grossLoss)
      : grossProfit > 0
        ? 999
        : 0;
  const avgCashPct = timeline.length > 0 ? round2(cashPctSum / timeline.length) : 100;
  const daysAbove50CashPct =
    timeline.length > 0 ? round2((daysAbove50Cash / timeline.length) * 100) : 100;
  const riskAdjustedRatio =
    maxStrategyDd > 0.5 ? round2(strategyCagr / maxStrategyDd) : 0;

  const perAssetStats: SimulatedAssetBreakdown[] = Array.from(perAssetMap.entries())
    .map(([symbol, s]) => ({
      symbol,
      assetClass: s.assetClass,
      trades: s.trades,
      wins: s.wins,
      winRatePct: s.trades > 0 ? round2((s.wins / s.trades) * 100) : 0,
      netPnlUsd: round2(s.netPnlUsd),
      avgPnlPct: s.trades > 0 ? round2(s.pctSum / s.trades) : 0,
    }))
    .sort((a, b) => b.netPnlUsd - a.netPnlUsd);

  return {
    years,
    fromDate: timeline.length > 0 ? dateStr(timeline[0]) : dateStr(fromTime),
    toDate: timeline.length > 0 ? dateStr(timeline[timeline.length - 1]) : dateStr(fromTime),
    assetsSimulated: prepared.map((p) => p.symbol),
    tradingDays: timeline.length,
    strategy: {
      finalEquity: round2(finalStrategy),
      netReturnUsd,
      netReturnPct,
      cagrPct: strategyCagr,
      maxDrawdownPct: round2(maxStrategyDd),
      totalTrades,
      winningTrades: wins,
      losingTrades: totalTrades - wins,
      winRatePct,
      profitFactor,
      avgCashPct,
      daysAbove50CashPct,
      riskAdjustedRatio,
    },
    buyAndHold: {
      finalEquity: round2(finalBh),
      netReturnUsd: bhReturnUsd,
      netReturnPct: bhReturnPct,
      cagrPct: bhCagr,
      maxDrawdownPct: round2(maxBhDd),
    },
    alphaPct: round2(netReturnPct - bhReturnPct),
    drawdownReductionPct: round2(maxBhDd - maxStrategyDd),
    equityCurve: downsampleCurve(curve, 260),
    trades: trades.slice(-250).reverse(),
    perAssetStats,
  };
}

/**
 * Runs genuine year-by-year isolated simulations starting fresh at `initialCapital`
 * on January 1 of each calendar year, physically discarding every candle after Dec 31
 * so zero future information can ever leak into indicators or entry/exit decisions.
 */
export function simulateCalendarYears(params: {
  assets: SimulationAssetInput[];
  years: number[];
  initialCapital: number;
  investorStrategy: InvestorStrategyId;
  riskProfile: RiskProfile | string;
  minCashReservePct: number;
  allocationPct: number;
  maxOpenPositions: number;
  feePct?: number;
}): AnnualBacktestReport[] {
  const sortedYears = Array.from(new Set(params.years)).sort((a, b) => b - a);
  return sortedYears.map((year) => {
    const fromTime = Math.floor(Date.UTC(year, 0, 1, 0, 0, 0) / 1000);
    const toTime = Math.floor(Date.UTC(year, 11, 31, 23, 59, 59) / 1000);
    const simulation = simulatePortfolioOpportunities({
      assets: params.assets,
      fromTime,
      toTime,
      years: 1,
      initialCapital: params.initialCapital,
      investorStrategy: params.investorStrategy,
      riskProfile: params.riskProfile,
      minCashReservePct: params.minCashReservePct,
      allocationPct: params.allocationPct,
      maxOpenPositions: params.maxOpenPositions,
      feePct: params.feePct,
    });
    return {
      year,
      initialCapital: params.initialCapital,
      simulation,
    };
  });
}
