import {
  AssetClass,
  InvestorStrategyId,
  RiskProfile,
} from "@/lib/paper/presets";
import { RADAR_PATTERNS } from "@/lib/radar/patterns";
import { Candle, MarketType } from "@/lib/types";
import { getAssetProfile } from "./fundamentals";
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
  exitReason:
    | "TP"
    | "SL"
    | "TRAILING_SL"
    | "STRATEGY_EXIT"
    | "ROTATION"
    | "PARTIAL_TRIM"
    | "STRUCTURAL_EXIT"
    | "YEAR_END"
    | "END_OF_DATA";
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
  qualityBonus: number;
  companyName: string;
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
  lastBuyTime: number;
  lastTrimTime: number;
  avgEntryPrice: number;
  shares: number;
  totalCostUsd: number;
  totalEntryFeesUsd: number;
  tranches: number;
  entryReason: string;
  lastScore: number;
}

const KEY_BUY_PATTERNS = RADAR_PATTERNS.filter((p) =>
  p.side === "LONG" &&
  [
    "sr_support_bounce_long",
    "trend_rsi_pullback_long",
    "bb_lower_reversion_long",
    "zscore_mean_reversion_long",
    "smc_liquidity_sweep_long",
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
 * Strictly causal Buy & Hold Inteligente portfolio simulator.
 * - NO longs/shorts, NO leverage, NO fixed take-profits that clip winning stocks early!
 * - Builds initial core gradually without dumping 100% cash on day 1.
 * - Accumulates aggressively (up to 3 tranches) when great companies hit genuine dips.
 * - Lets winners compound all year; only trims 25% during extreme euphoria/overweight.
 * - Rotates out of defensive bond ETFs or stagnant laggards when a superior dip appears.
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
  // Normal tactical cash reserve (dry powder) kept aside for dips
  const tacticalReservePct = Math.max(5, Math.min(60, minCashReservePct));
  const baseAllocPct = Math.max(10, Math.min(30, allocationPct || 18));
  const maxHoldings = Math.max(1, Math.min(12, Math.max(maxOpenPositions, 5)));
  const maxSingleWeightPct =
    input.assets.length <= 2 ? 78 : input.assets.length <= 4 ? 48 : 36;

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
    const fallbackEnd =
      toTime !== undefined ? dateStr(toTime) : dateStr(Math.floor(Date.now() / 1000));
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
    const profile = getAssetProfile(a.symbol, a.market);
    const ctx = precomputeOpportunityContext(a.candles);
    const timeToIdx = new Map<number, number>();
    let firstVisibleIdx = -1;

    for (let i = 0; i < a.candles.length; i++) {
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
      assetClass: profile.assetClass,
      qualityBonus: profile.qualityBonus,
      companyName: profile.companyName,
      candles: a.candles,
      ctx,
      timeToIdx,
      firstVisibleIdx,
      bhShares,
      bhInitialClose,
    };
  });

  // Unified daily UTC timeline strictly inside [fromDay, toDay]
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

  const markPositionValue = (pos: OpenSimPosition): number => {
    const px = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
    return Math.max(0, pos.shares * px);
  };

  const computeEquity = (): number => {
    let invested = 0;
    for (const pos of openMap.values()) {
      invested += markPositionValue(pos);
    }
    return cash + invested;
  };

  const buyIntoPosition = (
    asset: PreparedAsset,
    dayTs: number,
    price: number,
    allocUsd: number,
    reason: string,
    score: number,
  ) => {
    if (allocUsd < 50 || price <= 0 || cash < allocUsd) return;
    const netNotional = allocUsd / (1 + feeRate);
    const entryFee = allocUsd - netNotional;
    const newShares = netNotional / price;

    cash -= allocUsd;
    const existing = openMap.get(asset.symbol);
    if (!existing) {
      openMap.set(asset.symbol, {
        symbol: asset.symbol,
        assetClass: asset.assetClass,
        entryTime: dayTs,
        entryDate: dateStr(dayTs),
        lastBuyTime: dayTs,
        lastTrimTime: 0,
        avgEntryPrice: price,
        shares: newShares,
        totalCostUsd: allocUsd,
        totalEntryFeesUsd: entryFee,
        tranches: 1,
        entryReason: reason,
        lastScore: score,
      });
    } else {
      const totalShares = existing.shares + newShares;
      const totalCost = existing.totalCostUsd + allocUsd;
      existing.avgEntryPrice =
        totalShares > 0
          ? (existing.avgEntryPrice * existing.shares + price * newShares) / totalShares
          : price;
      existing.shares = totalShares;
      existing.totalCostUsd = totalCost;
      existing.totalEntryFeesUsd += entryFee;
      existing.lastBuyTime = dayTs;
      existing.tranches += 1;
      existing.lastScore = Math.max(existing.lastScore, score);
      existing.entryReason = `${existing.entryReason.split(" (+")[0]} (+${existing.tranches - 1} acum.)`;
    }
  };

  const sellFromPosition = (
    pos: OpenSimPosition,
    dayTs: number,
    exitPrice: number,
    fraction: number,
    exitReason: SimulatedPortfolioTrade["exitReason"],
  ) => {
    const safeFrac = Math.min(1, Math.max(0.05, fraction));
    const sellShares = pos.shares * safeFrac;
    const costPortion = pos.totalCostUsd * safeFrac;
    const entryFeePortion = pos.totalEntryFeesUsd * safeFrac;
    const grossProceeds = sellShares * exitPrice;
    const exitFee = grossProceeds * feeRate;
    const netProceeds = Math.max(0, grossProceeds - exitFee);
    const netPnl = netProceeds - costPortion;

    cash += netProceeds;

    const holdingDays = Math.max(1, Math.round((dayTs - pos.entryTime) / 86_400));
    trades.push({
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      entryDate: pos.entryDate,
      exitDate: dateStr(dayTs),
      entryPrice: round2(pos.avgEntryPrice),
      exitPrice: round2(exitPrice),
      investedUsd: round2(costPortion),
      pnlUsd: round2(netPnl),
      pnlPct: costPortion > 0 ? round2((netPnl / costPortion) * 100) : 0,
      holdingDays,
      entryReason: pos.entryReason,
      exitReason,
    });

    if (safeFrac >= 0.995) {
      openMap.delete(pos.symbol);
    } else {
      pos.shares -= sellShares;
      pos.totalCostUsd -= costPortion;
      pos.totalEntryFeesUsd -= entryFeePortion;
      pos.lastTrimTime = dayTs;
    }
  };

  const assetBySymbol = new Map(prepared.map((p) => [p.symbol, p]));

  for (let d = 0; d < timeline.length; d++) {
    const dayTs = timeline[d];
    const isLastDay = d === timeline.length - 1;

    // Update latest prices for today
    const evalsToday = new Map<string, ReturnType<typeof evaluateStrategyAtBar>>();
    for (const p of prepared) {
      const idx = p.timeToIdx.get(dayTs);
      if (idx === undefined) continue;
      lastKnownClose.set(p.symbol, p.candles[idx].close);
      if (idx >= 60) {
        evalsToday.set(
          p.symbol,
          evaluateStrategyAtBar(idx, p.candles, p.ctx, p.assetClass, investorStrategy, undefined, p.symbol),
        );
      }
    }

    const soldToday = new Set<string>();
    const equityNow = computeEquity();

    // 1) Manage existing holdings (LET WINNERS RUN — only partial trim on extreme euphoria/overweight or severe structural collapse)
    if (!isLastDay) {
      for (const pos of Array.from(openMap.values())) {
        const asset = assetBySymbol.get(pos.symbol);
        const ev = evalsToday.get(pos.symbol);
        if (!asset || !ev) continue;

        const px = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
        const holdingDays = (dayTs - pos.entryTime) / 86_400;
        const sinceLastTrim = pos.lastTrimTime ? (dayTs - pos.lastTrimTime) / 86_400 : 999;
        const gainPct =
          pos.avgEntryPrice > 0 ? ((px - pos.avgEntryPrice) / pos.avgEntryPrice) * 100 : 0;
        const posWeightPct = equityNow > 0 ? (markPositionValue(pos) / equityNow) * 100 : 0;

        pos.lastScore = ev.score;

        // A) Partial trim (25%) ONLY when winning BIG + extreme euphoria OR truly overweight in a diversified portfolio (4+ assets)
        if (
          sinceLastTrim >= 45 &&
          holdingDays >= 30 &&
          ((gainPct >= 45 && ev.isExtremeEuphoria) ||
            (prepared.length >= 4 && posWeightPct >= Math.max(42, maxSingleWeightPct + 8)))
        ) {
          sellFromPosition(pos, dayTs, px, 0.25, "PARTIAL_TRIM");
          continue;
        }

        // B) Severe structural exit ONLY on catastrophic collapse below EMA200 (never normal dips!)
        if (
          asset.assetClass !== "BOND" &&
          holdingDays >= 45 &&
          gainPct <= -20 &&
          ev.isStructuralBreakdown
        ) {
          sellFromPosition(pos, dayTs, px, 1.0, "STRUCTURAL_EXIT");
          soldToday.add(pos.symbol);
        }
      }
    }

    // 2) Buy Opportunities & Gradual Starter Build + Accumulation + Rotation
    if (!isLastDay) {
      const currentEquity = computeEquity();
      const effectiveBaseAlloc = Math.max(
        baseAllocPct,
        Math.min(36, Math.round(90 / Math.max(1, prepared.length))),
      );
      const dipOpportunities: Array<{ asset: PreparedAsset; ev: ReturnType<typeof evaluateStrategyAtBar>; score: number; reason: string }> = [];
      const starterCandidates: Array<{ asset: PreparedAsset; ev: ReturnType<typeof evaluateStrategyAtBar>; score: number; reason: string }> = [];

      for (const p of prepared) {
        if (soldToday.has(p.symbol)) continue;
        const idx = p.timeToIdx.get(dayTs);
        const ev = evalsToday.get(p.symbol);
        if (idx === undefined || !ev) continue;
        const px = p.candles[idx].close;
        const existing = openMap.get(p.symbol);

        // Check if we can accumulate another tranche into an existing winner/leader on a real dip
        if (existing) {
          const daysSinceLastBuy = (dayTs - existing.lastBuyTime) / 86_400;
          const weightPct = currentEquity > 0 ? (markPositionValue(existing) / currentEquity) * 100 : 0;
          if (
            ev.isHighConvictionDip &&
            existing.tranches < 3 &&
            daysSinceLastBuy >= 12 &&
            px <= existing.avgEntryPrice * 0.96 &&
            weightPct < maxSingleWeightPct
          ) {
            dipOpportunities.push({
              asset: p,
              ev,
              score: ev.score + 4,
              reason: `Acumulación en caída (-${ev.drawdownFrom52wHighPct.toFixed(0)}% máx. 52s)`,
            });
          }
          continue;
        }

        // Check pattern confirmation
        let patName: string | null = null;
        if (!ev.isHighConvictionDip && (p.ctx.rsi14[idx] ?? 50) <= 56) {
          for (const pat of KEY_BUY_PATTERNS) {
            if (pat.evaluate(idx, p.candles, p.ctx)) {
              patName = pat.name;
              break;
            }
          }
        }

        if (ev.isHighConvictionDip) {
          dipOpportunities.push({
            asset: p,
            ev,
            score: ev.score,
            reason: `Oportunidad en caída (-${ev.drawdownFrom52wHighPct.toFixed(0)}% máx. 52s)`,
          });
        } else if (ev.shouldBuy || patName) {
          dipOpportunities.push({
            asset: p,
            ev,
            score: Math.max(ev.score, 68),
            reason: patName ? `Soporte / ${patName}` : `Zona de compra (${ev.anchorLabel})`,
          });
        } else if (ev.isStarterBuyable && openMap.size < maxHoldings) {
          starterCandidates.push({
            asset: p,
            ev,
            score: ev.score + p.qualityBonus * 0.8,
            reason: `Entrada inicial Buy & Hold (${p.companyName})`,
          });
        }
      }

      dipOpportunities.sort((a, b) => b.score - a.score);
      starterCandidates.sort((a, b) => b.score - a.score);

      // A) High-Conviction Dip Buys & Accumulations (max 1 entry/day so we scale in calmly!)
      let buysToday = 0;
      for (const opp of dipOpportunities) {
        if (buysToday >= 1) break;
        const eq = computeEquity();
        const isHighConv = opp.ev.isHighConvictionDip || opp.score >= 76;
        const allowedFloorPct = isHighConv ? Math.min(5, tacticalReservePct) : tacticalReservePct;
        const minCashUsd = eq * (allowedFloorPct / 100);
        let available = Math.max(0, cash - minCashUsd);

        // If an ELITE opportunity appears and we're short on cash, ROTATE out of a weak/defensive holding!
        if (available < eq * 0.08 && isHighConv && openMap.size >= 2) {
          const rotationCandidates = Array.from(openMap.values())
            .filter((pos) => {
              if (pos.symbol === opp.asset.symbol) return false;
              const age = (dayTs - pos.entryTime) / 86_400;
              if (age < 20) return false;
              const curPx = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
              const pnlPct =
                pos.avgEntryPrice > 0 ? ((curPx - pos.avgEntryPrice) / pos.avgEntryPrice) * 100 : 0;
              // Never rotate out of a strong winner (+12%+)!
              if (pnlPct >= 12) return false;
              // Bonds act as dry powder when a high-conviction stock dips
              if (pos.assetClass === "BOND" && opp.asset.assetClass !== "BOND") return true;
              // Or a stagnant/lagging stock scoring meaningfully below the new opportunity
              return pnlPct < 4 && pos.lastScore + 12 <= opp.score;
            })
            .sort((a, b) => {
              // Prefer selling bond reserve first, then weakest score
              if (a.assetClass === "BOND" && b.assetClass !== "BOND") return -1;
              if (b.assetClass === "BOND" && a.assetClass !== "BOND") return 1;
              return a.lastScore - b.lastScore;
            });

          if (rotationCandidates.length > 0) {
            const victim = rotationCandidates[0];
            const vPx = lastKnownClose.get(victim.symbol) ?? victim.avgEntryPrice;
            sellFromPosition(victim, dayTs, vPx, 1.0, "ROTATION");
            soldToday.add(victim.symbol);
            available = Math.max(0, cash - eq * 0.03);
          }
        }

        if (available < 80) continue;
        const alreadyHeld = openMap.has(opp.asset.symbol);
        if (!alreadyHeld && openMap.size >= maxHoldings) continue;

        const targetTicket = alreadyHeld
          ? eq * ((effectiveBaseAlloc * 0.8) / 100)
          : eq * ((isHighConv ? effectiveBaseAlloc * 1.2 : effectiveBaseAlloc) / 100);
        const alloc = round2(Math.min(available, targetTicket));
        if (alloc < 80) continue;

        const px = lastKnownClose.get(opp.asset.symbol) ?? 0;
        buyIntoPosition(opp.asset, dayTs, px, alloc, opp.reason, opp.score);
        buysToday++;
      }

      // B) Gradual Initial Portfolio Build (scales in smoothly over early days, keeping tactical cash reserve!)
      const postDipEq = computeEquity();
      const postDipCashPct = postDipEq > 0 ? (cash / postDipEq) * 100 : 100;
      if (
        buysToday === 0 &&
        postDipCashPct > Math.max(tacticalReservePct + 12, 38) &&
        starterCandidates.length > 0
      ) {
        const minCashUsd = postDipEq * (tacticalReservePct / 100);
        // Scale in calmly: 1 starter purchase every 3 trading days so we never dump cash all at once
        if (d % 3 === 0) {
          const top = starterCandidates[0];
          const avail = Math.max(0, cash - minCashUsd);
          const ticket = round2(Math.min(avail, postDipEq * ((effectiveBaseAlloc * 0.9) / 100)));
          if (ticket >= 80) {
            const px = lastKnownClose.get(top.asset.symbol) ?? 0;
            buyIntoPosition(top.asset, dayTs, px, ticket, top.reason, top.score);
          }
        }
      }
    }

    // 3) End-of-year / end-of-period mark-to-market snapshot of held positions
    if (isLastDay) {
      const eodReason: SimulatedPortfolioTrade["exitReason"] =
        toTime !== undefined ? "YEAR_END" : "END_OF_DATA";
      for (const pos of Array.from(openMap.values())) {
        const closePx = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
        sellFromPosition(pos, dayTs, closePx, 1.0, eodReason);
      }
    }

    // 4) Record daily equity curve vs equal-weight Buy & Hold
    const strategyEquity = computeEquity();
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
    finalStrategy > 0
      ? round2((Math.pow(finalStrategy / initialCapital, 1 / spanYears) - 1) * 100)
      : -100;
  const bhCagr =
    finalBh > 0
      ? round2((Math.pow(finalBh / initialCapital, 1 / spanYears) - 1) * 100)
      : -100;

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
 * Runs genuine year-by-year isolated Buy & Hold Inteligente simulations starting fresh
 * at `initialCapital` on January 1 of each calendar year, physically discarding every candle
 * after Dec 31 so zero future information can ever leak into decisions.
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
