import { BacktestMetrics, EquityPoint, SimulatedTrade } from "./types";

export interface MetricsInput {
  initialCapital: number;
  finalCapital: number;
  buyAndHoldFinalUsd: number;
  trades: SimulatedTrade[];
  equityCurve: EquityPoint[];
}

function round(val: number, decimals = 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function computeBacktestMetrics(input: MetricsInput): BacktestMetrics {
  const { initialCapital, finalCapital, buyAndHoldFinalUsd, trades, equityCurve } = input;

  const netReturnUsd = finalCapital - initialCapital;
  const netReturnPct = initialCapital > 0 ? (netReturnUsd / initialCapital) * 100 : 0;

  const buyAndHoldReturnPct =
    initialCapital > 0 ? ((buyAndHoldFinalUsd - initialCapital) / initialCapital) * 100 : 0;
  const alphaVsBuyAndHoldPct = netReturnPct - buyAndHoldReturnPct;

  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;
  let grossProfitUsd = 0;
  let grossLossUsd = 0;
  let sumWinPct = 0;
  let sumLossPct = 0;
  let totalFeesUsd = 0;
  let longTrades = 0;
  let shortTrades = 0;

  let currWinStreak = 0;
  let currLossStreak = 0;
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;

  for (const t of trades) {
    totalFeesUsd += t.feeUsd;
    if (t.side === "LONG") longTrades++;
    else shortTrades++;

    if (t.pnlUsd > 0) {
      winningTrades++;
      grossProfitUsd += t.pnlUsd;
      sumWinPct += t.pnlPct;
      currWinStreak++;
      currLossStreak = 0;
      if (currWinStreak > maxConsecutiveWins) maxConsecutiveWins = currWinStreak;
    } else if (t.pnlUsd < 0) {
      losingTrades++;
      grossLossUsd += Math.abs(t.pnlUsd);
      sumLossPct += t.pnlPct;
      currLossStreak++;
      currWinStreak = 0;
      if (currLossStreak > maxConsecutiveLosses) maxConsecutiveLosses = currLossStreak;
    } else {
      breakevenTrades++;
      currWinStreak = 0;
      currLossStreak = 0;
    }
  }

  const totalTrades = trades.length;
  const winRatePct = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
  const profitFactor =
    grossLossUsd > 0
      ? grossProfitUsd / grossLossUsd
      : grossProfitUsd > 0
        ? 999
        : 0;

  const avgWinPct = winningTrades > 0 ? sumWinPct / winningTrades : 0;
  const avgLossPct = losingTrades > 0 ? sumLossPct / losingTrades : 0;
  const avgWinUsd = winningTrades > 0 ? grossProfitUsd / winningTrades : 0;
  const avgLossUsd = losingTrades > 0 ? -(grossLossUsd / losingTrades) : 0;
  const avgRiskReward =
    avgLossPct < 0
      ? avgWinPct / Math.abs(avgLossPct)
      : avgWinPct > 0
        ? 99
        : 0;
  const expectancyUsd = totalTrades > 0 ? netReturnUsd / totalTrades : 0;

  let peakEquity = initialCapital;
  let maxDrawdownPct = 0;
  let maxDrawdownUsd = 0;

  for (const pt of equityCurve) {
    if (pt.equity > peakEquity) {
      peakEquity = pt.equity;
    }
    const ddUsd = peakEquity - pt.equity;
    const ddPct = peakEquity > 0 ? (ddUsd / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
    if (ddUsd > maxDrawdownUsd) maxDrawdownUsd = ddUsd;
  }

  return {
    initialCapital: round(initialCapital, 2),
    finalCapital: round(finalCapital, 2),
    netReturnUsd: round(netReturnUsd, 2),
    netReturnPct: round(netReturnPct, 2),
    buyAndHoldFinalUsd: round(buyAndHoldFinalUsd, 2),
    buyAndHoldReturnPct: round(buyAndHoldReturnPct, 2),
    alphaVsBuyAndHoldPct: round(alphaVsBuyAndHoldPct, 2),
    totalTrades,
    winningTrades,
    losingTrades,
    breakevenTrades,
    winRatePct: round(winRatePct, 2),
    profitFactor: round(profitFactor, 2),
    maxDrawdownPct: round(maxDrawdownPct, 2),
    maxDrawdownUsd: round(maxDrawdownUsd, 2),
    avgWinPct: round(avgWinPct, 2),
    avgLossPct: round(avgLossPct, 2),
    avgWinUsd: round(avgWinUsd, 2),
    avgLossUsd: round(avgLossUsd, 2),
    avgRiskReward: round(avgRiskReward, 2),
    expectancyUsd: round(expectancyUsd, 2),
    totalFeesUsd: round(totalFeesUsd, 2),
    maxConsecutiveWins,
    maxConsecutiveLosses,
    longTrades,
    shortTrades,
  };
}
