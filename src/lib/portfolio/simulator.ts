import {
  AssetClass,
  InvestorStrategyId,
  RiskProfile,
} from "@/lib/paper/presets";
import { Candle, MarketType } from "@/lib/types";
import { QualityTier, getAssetProfile } from "./fundamentals";
import {
  ExtendedOpportunityContext,
  ProExecutionThesis,
  buildCausalProThesis,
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
  /** When > 0, starts with `monthlyContributionUsd` on day 1 and adds that amount each calendar month */
  monthlyContributionUsd?: number;
  investorStrategy: InvestorStrategyId;
  riskProfile: RiskProfile | string;
  minCashReservePct: number;
  allocationPct: number;
  maxOpenPositions: number;
  feePct?: number;
}

export interface MonthlyContributionBuy {
  symbol: string;
  amountUsd: number;
  price: number;
  reason: string;
}

export interface MonthlyContributionAction {
  month: string; // YYYY-MM
  depositedUsd: number;
  totalContributedUsd: number;
  bought: MonthlyContributionBuy[];
  action: "BUY" | "HOLD_CASH";
  summary: string;
  endEquityUsd: number;
  endCashUsd: number;
  endCashPct: number;
}

export interface AnnualBacktestReport {
  year: number;
  initialCapital: number;
  isYearToDate: boolean;
  simulation: PortfolioSimulationResult;
}

export interface SimulatedOpenPositionSnapshot {
  symbol: string;
  market: MarketType;
  assetClass: AssetClass;
  entryTime: number;
  entryDate: string;
  avgEntryPrice: number;
  currentPrice: number;
  shares: number;
  allocatedUsd: number;
  entryFeeUsd: number;
  notionalUsd: number;
  unrealizedPnlUsd: number;
  unrealizedPnlPct: number;
  tranches: number;
  entryReason: string;
  compounderScore: number;
}

export interface SimulationEquityPoint {
  time: number;
  date: string;
  strategyEquity: number;
  buyAndHoldEquity: number;
  cashUsd: number;
  cashPct: number;
  /** Intraday peak cash % reached right after a sale/trim before instant reinvestment */
  intradayPeakCashPct?: number;
  soldProceedsUsd?: number;
  boughtUsd?: number;
  cashEventSummary?: string;
  /** Cumulative contributed capital (only set when monthlyContributionUsd > 0) */
  contributedUsd?: number;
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
  dividendUsd: number;
  dividendPct: number;
  holdingDays: number;
  entryReason: string;
  entryProThesis?: ProExecutionThesis;
  exitProThesis?: ProExecutionThesis;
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

export interface SimulatedChartEvent {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  date: string;
  price: number;
  amountUsd: number;
  reason: string;
  proThesis?: ProExecutionThesis;
  isAddition?: boolean;
  pnlUsd?: number;
  pnlPct?: number;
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
    priceReturnUsd: number;
    priceReturnPct: number;
    dividendReturnUsd: number;
    dividendReturnPct: number;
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
    priceReturnUsd: number;
    priceReturnPct: number;
    dividendReturnUsd: number;
    dividendReturnPct: number;
    cagrPct: number;
    maxDrawdownPct: number;
  };
  alphaPct: number;
  drawdownReductionPct: number;
  monthlyContributionUsd: number;
  totalContributedUsd: number;
  monthlyPlanHistory: MonthlyContributionAction[];
  finalCashUsd: number;
  finalOpenPositions: SimulatedOpenPositionSnapshot[];
  equityCurve: SimulationEquityPoint[];
  trades: SimulatedPortfolioTrade[];
  chartEvents: SimulatedChartEvent[];
  perAssetStats: SimulatedAssetBreakdown[];
}

interface PreparedAsset {
  symbol: string;
  market: MarketType;
  assetClass: AssetClass;
  qualityTier: QualityTier;
  qualityBonus: number;
  idealDipMinPct: number;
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
  avgRawEntryPrice: number;
  shares: number;
  totalCostUsd: number;
  totalEntryFeesUsd: number;
  tranches: number;
  entryReason: string;
  entryProThesis?: ProExecutionThesis;
  lastCompounderScore: number;
}

function dateStr(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function assetBucket(ac: AssetClass): "EQUITY" | "BOND" | "ALT" {
  if (ac === "BOND") return "BOND";
  if (ac === "COMMODITY" || ac === "CRYPTO") return "ALT";
  return "EQUITY";
}

function computeCoreTargetWeights(
  coreLeaders: Array<{
    asset: PreparedAsset;
    ev: ReturnType<typeof evaluateStrategyAtBar>;
  }>,
  coreTargetPct: number,
  investorStrategy: InvestorStrategyId,
  riskProfile: string,
): number[] {
  if (coreLeaders.length === 0) return [];
  const buckets = new Set(coreLeaders.map((l) => assetBucket(l.asset.assetClass)));

  // Pure single-class portfolio: gentle ERC quality/vol weighting
  if (buckets.size === 1) {
    const raw = coreLeaders.map(({ asset, ev }) => {
      const qFactor = asset.qualityTier === "A+" ? 1.2 : asset.qualityTier === "A" ? 1.0 : 0.75;
      return qFactor / Math.sqrt(Math.max(8, ev.annualizedVolPct));
    });
    const sum = raw.reduce((a, b) => a + b, 0) || 1;
    return raw.map((w) => (w / sum) * coreTargetPct);
  }

  // Mixed portfolio: enforce explicit institutional asset-class buckets so low-vol bonds don't drown SPY/QQQ!
  let baseBucketPct: Record<"EQUITY" | "BOND" | "ALT", number>;
  if (investorStrategy === "ANTONACCI_MOMENTUM") {
    const eqLeaders = coreLeaders.filter((l) => assetBucket(l.asset.assetClass) === "EQUITY");
    const eqHealthy =
      eqLeaders.length > 0 &&
      eqLeaders.filter((l) => l.ev.aboveEma200 && l.ev.ret126dPct > 0).length >=
        Math.ceil(eqLeaders.length / 2);
    baseBucketPct = eqHealthy
      ? { EQUITY: 0.75, BOND: 0.2, ALT: 0.05 }
      : { EQUITY: 0.25, BOND: 0.7, ALT: 0.05 };
  } else if (investorStrategy === "DALIO_ALL_WEATHER" || riskProfile === "CONSERVADOR") {
    baseBucketPct = { EQUITY: 0.6, BOND: 0.3, ALT: 0.1 };
  } else {
    baseBucketPct = { EQUITY: 0.75, BOND: 0.15, ALT: 0.1 };
  }

  let presentSum = 0;
  for (const b of buckets) presentSum += baseBucketPct[b];
  if (presentSum <= 0) presentSum = 1;

  // Score weights within each bucket
  const rawByBucket: Record<"EQUITY" | "BOND" | "ALT", number> = {
    EQUITY: 0,
    BOND: 0,
    ALT: 0,
  };
  const itemRaw = coreLeaders.map(({ asset, ev }) => {
    const qFactor = asset.qualityTier === "A+" ? 1.2 : asset.qualityTier === "A" ? 1.0 : 0.75;
    const score = Math.max(20, ev.compounderScore);
    const val = (score * qFactor) / Math.sqrt(Math.max(8, ev.annualizedVolPct));
    rawByBucket[assetBucket(asset.assetClass)] += val;
    return val;
  });

  return coreLeaders.map((l, idx) => {
    const b = assetBucket(l.asset.assetClass);
    const bucketPct = (baseBucketPct[b] / presentSum) * coreTargetPct;
    const bSum = rawByBucket[b] || 1;
    return (itemRaw[idx] / bSum) * bucketPct;
  });
}

function downsampleCurve(
  points: SimulationEquityPoint[],
  maxPoints = 260,
): SimulationEquityPoint[] {
  if (points.length <= maxPoints) return points;
  const keepIdx = new Set<number>([0, points.length - 1]);
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    keepIdx.add(i === maxPoints - 1 ? points.length - 1 : Math.round(i * step));
  }
  // Always retain sale/liquidity-spike days so the chart never drops intraday columns
  for (let i = 0; i < points.length; i++) {
    if ((points[i].soldProceedsUsd ?? 0) > 0) {
      keepIdx.add(i);
    }
  }
  return Array.from(keepIdx)
    .sort((a, b) => a - b)
    .map((idx) => points[idx]);
}

/**
 * Institutional Low-Turnover Buy & Hold Portfolio Simulator (strictly causal).
 *
 * Principles (Terry Smith, Warren Buffett, Chris Mayer, multi-factor Quality + Momentum + ERC):
 * 1. Two-layer capital:
 *    - Core (~70%–88%): concentrated in top `coreHoldingsCount` quality leaders (`compounderScore`),
 *      scaled in calmly without dumping 100% cash on day 1, weighted gently toward A+ / lower vol (ERC-style).
 *    - Tactical Cash Reserve (12%–30%): strictly protected from -2% daily noise.
 *      Unlocked down to 3% ONLY during genuine market dips (`isRealMarketDip`) or >=10% portfolio drawdown.
 * 2. "Do Nothing" discipline:
 *    - NO fixed TP cutting winners early.
 *    - NO -20% panic `STRUCTURAL_EXIT`.
 *    - NO 20-day churn rotation.
 * 3. Quarterly review (`d > 0 && d % 63 === 0`): max 1 rotation per quarter, only replacing an aged
 *    holding (>=90d) below EMA 200 with negative 6M momentum in the bottom quartile by an A+/A leader
 *    above EMA 200, positive 6M momentum, RSI <= 65, beating it by >= +20 compounder points.
 * 4. Rare overweight trim (20%): only in diversified portfolios (>=4 assets) when one holding exceeds
 *    42% weight AND is in extreme euphoria (RSI >= 80).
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
    riskProfile,
    minCashReservePct,
  } = input;
  const feeRate = (input.feePct ?? 0.1) / 100;
  const monthlyContributionUsd = Math.max(0, Number(input.monthlyContributionUsd) || 0);
  const isMonthlyMode = monthlyContributionUsd > 0;
  const startCashCapital = isMonthlyMode ? monthlyContributionUsd : initialCapital;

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
        priceReturnUsd: 0,
        priceReturnPct: 0,
        dividendReturnUsd: 0,
        dividendReturnPct: 0,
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
        priceReturnUsd: 0,
        priceReturnPct: 0,
        dividendReturnUsd: 0,
        dividendReturnPct: 0,
        cagrPct: 0,
        maxDrawdownPct: 0,
      },
      alphaPct: 0,
      drawdownReductionPct: 0,
      monthlyContributionUsd,
      totalContributedUsd: startCashCapital,
      monthlyPlanHistory: [],
      finalCashUsd: startCashCapital,
      finalOpenPositions: [],
      equityCurve: [],
      trades: [],
      chartEvents: [],
      perAssetStats: [],
    };
  }

  const perAssetBhCapital = startCashCapital / validInputs.length;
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
      qualityTier: profile.qualityTier,
      qualityBonus: profile.qualityBonus,
      idealDipMinPct: profile.idealDipMinPct,
      companyName: profile.companyName,
      candles: a.candles,
      ctx,
      timeToIdx,
      firstVisibleIdx,
      bhShares,
      bhInitialClose,
    };
  });

  // Two-layer capital parameters
  const coreHoldingsCount =
    prepared.length <= 6
      ? prepared.length
      : Math.min(prepared.length, Math.max(6, Math.ceil(prepared.length * 0.65)));

  // Tactical cash reserve clamped to [12%, 30%] following user's conservative/aggressive preference
  const tacticalReservePct = Math.max(12, Math.min(30, minCashReservePct || 18));
  const coreTargetPct = 100 - tacticalReservePct;
  const isConservative = riskProfile === "CONSERVADOR";
  const emergencyFloorPct = isConservative
    ? Math.max(8, Math.round(tacticalReservePct * 0.45))
    : riskProfile === "MODERADO"
      ? 5
      : 3;
  const hasEquityBucket = prepared.some(
    (p) => p.assetClass === "STOCK" || p.assetClass === "ETF",
  );
  const maxSingleCoreWeightPct =
    prepared.length === 1
      ? coreTargetPct
      : prepared.length <= 3
        ? Math.min(50, coreTargetPct / prepared.length + 14)
        : Math.min(36, coreTargetPct / coreHoldingsCount + 14);
  const hardSingleMaxPct =
    prepared.length === 1 ? 97 : prepared.length <= 3 ? 65 : 42;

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

  let cash = startCashCapital;
  let totalContributedUsd = startCashCapital;
  let finalCashUsd = startCashCapital;
  // Scale-invariant minimum ticket sizes: keeps exact $50/$80 floors for $10k+ accounts
  // while letting small starter accounts ($100–$1,000) or monthly DCA ($50–$500/mo) execute cleanly.
  const orderScaleBase = isMonthlyMode ? monthlyContributionUsd : initialCapital;
  const minOrderUsd = isMonthlyMode
    ? Math.max(1, Math.min(80, orderScaleBase * 0.25))
    : Math.max(1, Math.min(80, orderScaleBase * 0.008));
  const minBuyHardUsd = isMonthlyMode
    ? Math.max(0.5, Math.min(50, orderScaleBase * 0.15))
    : Math.max(0.5, Math.min(50, orderScaleBase * 0.005));
  let finalOpenPositions: SimulatedOpenPositionSnapshot[] = [];
  const openMap = new Map<string, OpenSimPosition>();
  const lastKnownClose = new Map<string, number>();
  const lastKnownRawClose = new Map<string, number>();
  for (const p of prepared) {
    lastKnownClose.set(p.symbol, p.bhInitialClose);
    const firstBar = p.candles[p.firstVisibleIdx];
    lastKnownRawClose.set(p.symbol, firstBar?.rawClose ?? p.bhInitialClose);
  }

  let totalDividendUsd = 0;

  const trades: SimulatedPortfolioTrade[] = [];
  const chartEvents: SimulatedChartEvent[] = [];
  let chartEventSeq = 0;
  const curve: SimulationEquityPoint[] = [];
  const monthlyPlanHistory: MonthlyContributionAction[] = [];
  let activeMonthKey = timeline.length > 0 ? dateStr(timeline[0]).slice(0, 7) : "";
  let activeMonthDeposited = isMonthlyMode ? monthlyContributionUsd : 0;
  let activeMonthBuys: MonthlyContributionBuy[] = [];

  // Per-day intraday cash trackers (captures sale -> cash spike column -> instant buy)
  let daySoldProceedsUsd = 0;
  let dayBoughtUsd = 0;
  let dayPeakCashUsd = cash;
  let daySoldSymbols: string[] = [];
  let dayBoughtSymbols: string[] = [];
  let isClosingLastDayBookkeeping = false;

  let peakStrategy = startCashCapital;
  let maxStrategyDd = 0;
  let peakBh = startCashCapital;
  let maxBhDd = 0;
  let cashPctSum = 0;
  let daysAbove50Cash = 0;

  // Track cumulative Buy & Hold shares & invested capital per asset (supports monthly deposits)
  const bhSharesMap = new Map<string, number>();
  const bhRawCostMap = new Map<string, number>();
  const bhRawShareRefMap = new Map<string, number>();
  for (const p of prepared) {
    bhSharesMap.set(p.symbol, p.bhShares);
    const startBar = p.candles[p.firstVisibleIdx];
    const startRaw = startBar?.rawClose ?? p.bhInitialClose;
    bhRawCostMap.set(p.symbol, perAssetBhCapital);
    bhRawShareRefMap.set(p.symbol, startRaw > 0 ? (perAssetBhCapital / (1 + feeRate)) / startRaw : 0);
  }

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
    rawPrice: number,
    allocUsd: number,
    reason: string,
    compounderScore: number,
    proThesis?: ProExecutionThesis,
  ) => {
    if (allocUsd < minBuyHardUsd || price <= 0 || cash < allocUsd) return;
    const netNotional = allocUsd / (1 + feeRate);
    const entryFee = allocUsd - netNotional;
    const newShares = netNotional / price;
    const safeRaw = rawPrice > 0 ? rawPrice : price;

    cash -= allocUsd;
    dayBoughtUsd += allocUsd;
    dayBoughtSymbols.push(asset.symbol);
    if (isMonthlyMode) {
      activeMonthBuys.push({
        symbol: asset.symbol,
        amountUsd: round2(allocUsd),
        price: round2(price),
        reason,
      });
    }
    const existing = openMap.get(asset.symbol);
    chartEventSeq += 1;
    chartEvents.push({
      id: `evt-${chartEventSeq}`,
      symbol: asset.symbol,
      side: "BUY",
      date: dateStr(dayTs),
      price: round2(price),
      amountUsd: round2(allocUsd),
      reason,
      proThesis,
      isAddition: Boolean(existing),
    });
    if (!existing) {
      openMap.set(asset.symbol, {
        symbol: asset.symbol,
        assetClass: asset.assetClass,
        entryTime: dayTs,
        entryDate: dateStr(dayTs),
        lastBuyTime: dayTs,
        lastTrimTime: 0,
        avgEntryPrice: price,
        avgRawEntryPrice: safeRaw,
        shares: newShares,
        totalCostUsd: allocUsd,
        totalEntryFeesUsd: entryFee,
        tranches: 1,
        entryReason: reason,
        entryProThesis: proThesis,
        lastCompounderScore: compounderScore,
      });
    } else {
      const totalShares = existing.shares + newShares;
      const totalCost = existing.totalCostUsd + allocUsd;
      existing.avgEntryPrice =
        totalShares > 0
          ? (existing.avgEntryPrice * existing.shares + price * newShares) / totalShares
          : price;
      existing.avgRawEntryPrice =
        totalShares > 0
          ? (existing.avgRawEntryPrice * existing.shares + safeRaw * newShares) / totalShares
          : safeRaw;
      existing.shares = totalShares;
      existing.totalCostUsd = totalCost;
      existing.totalEntryFeesUsd += entryFee;
      existing.lastBuyTime = dayTs;
      existing.tranches += 1;
      existing.lastCompounderScore = compounderScore;
      existing.entryReason = `${existing.entryReason.split(" (+")[0]} (+${existing.tranches - 1} acum.)`;
      if (proThesis) existing.entryProThesis = proThesis;
    }
  };

  const sellFromPosition = (
    pos: OpenSimPosition,
    dayTs: number,
    exitPrice: number,
    exitRawPrice: number,
    fraction: number,
    exitReason: SimulatedPortfolioTrade["exitReason"],
    exitProThesis?: ProExecutionThesis,
  ) => {
    const safeFrac = Math.min(1, Math.max(0.05, fraction));
    const sellShares = pos.shares * safeFrac;
    const costPortion = pos.totalCostUsd * safeFrac;
    const entryFeePortion = pos.totalEntryFeesUsd * safeFrac;
    const grossProceeds = sellShares * exitPrice;
    const exitFee = grossProceeds * feeRate;
    const netProceeds = Math.max(0, grossProceeds - exitFee);
    const netPnl = netProceeds - costPortion;

    // Decompose Total Return into pure Price Return vs Dividend/Coupon Return (via adjclose/rawClose)
    const safeExitRaw = exitRawPrice > 0 ? exitRawPrice : exitPrice;
    const totalMult = pos.avgEntryPrice > 0 ? exitPrice / pos.avgEntryPrice : 1;
    const priceMult = pos.avgRawEntryPrice > 0 ? safeExitRaw / pos.avgRawEntryPrice : totalMult;
    const divPct =
      totalMult > 0 && priceMult > 0
        ? round2(Math.max(0, (totalMult / priceMult - 1) * 100))
        : 0;
    const divUsd = round2(costPortion * (divPct / 100));
    totalDividendUsd += divUsd;

    cash += netProceeds;
    if (!isClosingLastDayBookkeeping) {
      daySoldProceedsUsd += netProceeds;
      daySoldSymbols.push(pos.symbol);
      if (cash > dayPeakCashUsd) dayPeakCashUsd = cash;
      const soldPnlPct = costPortion > 0 ? round2((netPnl / costPortion) * 100) : 0;
      chartEventSeq += 1;
      chartEvents.push({
        id: `evt-${chartEventSeq}`,
        symbol: pos.symbol,
        side: "SELL",
        date: dateStr(dayTs),
        price: round2(exitPrice),
        amountUsd: round2(netProceeds),
        reason: exitReason,
        proThesis: exitProThesis,
        pnlUsd: round2(netPnl),
        pnlPct: soldPnlPct,
      });
    }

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
      dividendUsd: divUsd,
      dividendPct: divPct,
      holdingDays,
      entryReason: pos.entryReason,
      entryProThesis: pos.entryProThesis,
      exitProThesis,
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
  let lastCoreBuyDayIdx = -99;

  for (let d = 0; d < timeline.length; d++) {
    const dayTs = timeline[d];
    const isLastDay = d === timeline.length - 1;
    const dayMonthKey = dateStr(dayTs).slice(0, 7);

    // Reset intraday cash event trackers
    daySoldProceedsUsd = 0;
    dayBoughtUsd = 0;
    dayPeakCashUsd = cash;
    daySoldSymbols = [];
    dayBoughtSymbols = [];
    isClosingLastDayBookkeeping = false;

    // Evaluate every asset causally for today
    const evalsToday = new Map<string, ReturnType<typeof evaluateStrategyAtBar>>();
    for (const p of prepared) {
      const idx = p.timeToIdx.get(dayTs);
      if (idx === undefined) continue;
      lastKnownClose.set(p.symbol, p.candles[idx].close);
      lastKnownRawClose.set(p.symbol, p.candles[idx].rawClose ?? p.candles[idx].close);
      if (idx >= 60) {
        evalsToday.set(
          p.symbol,
          evaluateStrategyAtBar(
            idx,
            p.candles,
            p.ctx,
            p.assetClass,
            investorStrategy,
            undefined,
            p.symbol,
          ),
        );
      }
    }

    // Monthly DCA deposit on first trading day of each new calendar month
    if (isMonthlyMode && d > 0 && dayMonthKey !== activeMonthKey) {
      const prevEq = computeEquity();
      const prevCashPct = prevEq > 0 ? round2((cash / prevEq) * 100) : 100;
      const boughtSummary =
        activeMonthBuys.length > 0
          ? `Compró ${Array.from(new Set(activeMonthBuys.map((b) => b.symbol))).join(", ")} ($${round2(activeMonthBuys.reduce((s, b) => s + b.amountUsd, 0)).toFixed(0)})`
          : `Guardó los $${activeMonthDeposited.toFixed(0)} en efectivo esperando mejor precio`;
      monthlyPlanHistory.push({
        month: activeMonthKey,
        depositedUsd: round2(activeMonthDeposited),
        totalContributedUsd: round2(totalContributedUsd),
        bought: activeMonthBuys,
        action: activeMonthBuys.length > 0 ? "BUY" : "HOLD_CASH",
        summary: boughtSummary,
        endEquityUsd: round2(prevEq),
        endCashUsd: round2(cash),
        endCashPct: prevCashPct,
      });

      activeMonthKey = dayMonthKey;
      activeMonthDeposited = monthlyContributionUsd;
      activeMonthBuys = [];

      cash += monthlyContributionUsd;
      dayPeakCashUsd = Math.max(dayPeakCashUsd, cash);
      totalContributedUsd += monthlyContributionUsd;

      // Mirror identical monthly deposit in Buy & Hold benchmark
      const perAssetAdd = monthlyContributionUsd / prepared.length;
      const netAdd = perAssetAdd / (1 + feeRate);
      for (const p of prepared) {
        const px = lastKnownClose.get(p.symbol) ?? p.bhInitialClose;
        const rawPx = lastKnownRawClose.get(p.symbol) ?? px;
        if (px > 0) bhSharesMap.set(p.symbol, (bhSharesMap.get(p.symbol) ?? 0) + netAdd / px);
        if (rawPx > 0) {
          bhRawShareRefMap.set(p.symbol, (bhRawShareRefMap.get(p.symbol) ?? 0) + netAdd / rawPx);
          bhRawCostMap.set(p.symbol, (bhRawCostMap.get(p.symbol) ?? 0) + perAssetAdd);
        }
      }

      // Bump peaks proportionally on deposit so deposit cash isn't miscounted as drawdown
      peakStrategy += monthlyContributionUsd;
      peakBh += monthlyContributionUsd;
    }

    const soldToday = new Set<string>();
    const equityNow = computeEquity();
    const portfolioDdPct =
      peakStrategy > 0 ? ((peakStrategy - equityNow) / peakStrategy) * 100 : 0;

    // Keep position scores synced causally
    for (const pos of openMap.values()) {
      const ev = evalsToday.get(pos.symbol);
      if (ev) pos.lastCompounderScore = ev.compounderScore;
    }

    // 1) RARE OVERWEIGHT TRIM (20%) — only in diversified portfolios (>=4 assets), weight >=42% & RSI >=80
    if (!isLastDay && prepared.length >= 4) {
      for (const pos of Array.from(openMap.values())) {
        const asset = assetBySymbol.get(pos.symbol);
        const ev = evalsToday.get(pos.symbol);
        const idx = asset?.timeToIdx.get(dayTs);
        if (!asset || !ev || idx === undefined) continue;

        const px = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
        const rsi = asset.ctx.rsi14[idx] ?? 50;
        const holdingDays = (dayTs - pos.entryTime) / 86_400;
        const sinceLastTrim = pos.lastTrimTime ? (dayTs - pos.lastTrimTime) / 86_400 : 999;
        const posWeightPct = equityNow > 0 ? (markPositionValue(pos) / equityNow) * 100 : 0;

        if (
          holdingDays >= 60 &&
          sinceLastTrim >= 63 &&
          posWeightPct >= 42 &&
          rsi >= 80
        ) {
          const rawPx = lastKnownRawClose.get(pos.symbol) ?? px;
          const trimThesis = buildCausalProThesis({
            symbol: asset.symbol,
            assetClass: asset.assetClass,
            idx,
            candles: asset.candles,
            ctx: asset.ctx,
            price: px,
            supports: ev.supports,
            resistances: ev.resistances,
            drawdown52wPct: ev.drawdownFrom52wHighPct,
            side: "SELL",
            actionContext: `Recorte 20% por sobrepeso (${posWeightPct.toFixed(0)}% cartera) y euforia RSI ${rsi.toFixed(0)}`,
            compounderScore: ev.compounderScore,
            status: "TAKE_PROFIT",
          });
          sellFromPosition(pos, dayTs, px, rawPx, 0.20, "PARTIAL_TRIM", trimThesis);
        }
      }
    }

    // 2) QUARTERLY INSTITUTIONAL REVIEW (every ~63 trading days, max 1 rotation per quarter)
    if (!isLastDay && d > 0 && d % 63 === 0 && openMap.size >= 2 && prepared.length >= 2) {
      const allScores = prepared
        .map((p) => evalsToday.get(p.symbol)?.compounderScore)
        .filter((s): s is number => s !== undefined)
        .sort((a, b) => a - b);

      if (allScores.length >= 4) {
        const q25Index = Math.max(0, Math.floor(allScores.length * 0.25));
        const bottomQuartileCutoff = allScores[q25Index];

        // Victim must be aged >=90d, below EMA 200, negative 6M momentum, bottom quartile compounderScore
        const victims = Array.from(openMap.values())
          .filter((pos) => {
            const ev = evalsToday.get(pos.symbol);
            if (!ev) return false;
            const age = (dayTs - pos.entryTime) / 86_400;
            return (
              age >= 90 &&
              !ev.aboveEma200 &&
              ev.ret126dPct < 0 &&
              ev.compounderScore <= bottomQuartileCutoff
            );
          })
          .sort((a, b) => a.lastCompounderScore - b.lastCompounderScore);

        if (victims.length > 0) {
          const victim = victims[0];
          const victimScore = evalsToday.get(victim.symbol)?.compounderScore ?? victim.lastCompounderScore;

          // Replacement must be A+/A, above EMA 200, positive 6M momentum, RSI <= 65, and beat victim by >= +20 pts
          const candidates = prepared
            .filter((p) => {
              if (p.symbol === victim.symbol || openMap.has(p.symbol)) return false;
              if (p.qualityTier === "B") return false;
              const ev = evalsToday.get(p.symbol);
              const idx = p.timeToIdx.get(dayTs);
              if (!ev || idx === undefined) return false;
              const rsi = p.ctx.rsi14[idx] ?? 50;
              return (
                ev.aboveEma200 &&
                ev.ret126dPct > 0 &&
                rsi <= 65 &&
                ev.compounderScore >= victimScore + 20
              );
            })
            .sort(
              (a, b) =>
                (evalsToday.get(b.symbol)?.compounderScore ?? 0) -
                (evalsToday.get(a.symbol)?.compounderScore ?? 0),
            );

          if (candidates.length > 0) {
            const winner = candidates[0];
            const winnerEv = evalsToday.get(winner.symbol)!;
            const vPx = lastKnownClose.get(victim.symbol) ?? victim.avgEntryPrice;
            const vRawPx = lastKnownRawClose.get(victim.symbol) ?? vPx;
            const wPx = lastKnownClose.get(winner.symbol) ?? 0;
            const wRawPx = lastKnownRawClose.get(winner.symbol) ?? wPx;

            const victimAsset = assetBySymbol.get(victim.symbol);
            const victimEv = evalsToday.get(victim.symbol);
            const victimIdx = victimAsset?.timeToIdx.get(dayTs);
            const victimThesis =
              victimAsset && victimEv && victimIdx !== undefined
                ? buildCausalProThesis({
                    symbol: victimAsset.symbol,
                    assetClass: victimAsset.assetClass,
                    idx: victimIdx,
                    candles: victimAsset.candles,
                    ctx: victimAsset.ctx,
                    price: vPx,
                    supports: victimEv.supports,
                    resistances: victimEv.resistances,
                    drawdown52wPct: victimEv.drawdownFrom52wHighPct,
                    side: "SELL",
                    actionContext: `Rotación trimestral: reemplazada por ${winner.symbol} (+${winnerEv.compounderScore - victimScore} pts compounder)`,
                    compounderScore: victimEv.compounderScore,
                    status: victimEv.status,
                  })
                : undefined;

            sellFromPosition(victim, dayTs, vPx, vRawPx, 1.0, "ROTATION", victimThesis);
            soldToday.add(victim.symbol);

            const minCashFloorUsd = computeEquity() * (emergencyFloorPct / 100);
            const swapUsd = round2(Math.max(0, cash - minCashFloorUsd));
            if (swapUsd >= minOrderUsd && wPx > 0) {
              const winnerIdx = winner.timeToIdx.get(dayTs);
              const winnerThesis =
                winnerIdx !== undefined
                  ? buildCausalProThesis({
                      symbol: winner.symbol,
                      assetClass: winner.assetClass,
                      idx: winnerIdx,
                      candles: winner.candles,
                      ctx: winner.ctx,
                      price: wPx,
                      supports: winnerEv.supports,
                      resistances: winnerEv.resistances,
                      drawdown52wPct: winnerEv.drawdownFrom52wHighPct,
                      side: "BUY",
                      actionContext: `Rotación trimestral (+${winnerEv.compounderScore - victimScore} pts vs ${victim.symbol})`,
                      riskRewardRatio: winnerEv.riskRewardRatio,
                      compounderScore: winnerEv.compounderScore,
                      status: winnerEv.status,
                    })
                  : undefined;
              buyIntoPosition(
                winner,
                dayTs,
                wPx,
                wRawPx,
                Math.min(swapUsd, computeEquity() * (maxSingleCoreWeightPct / 100)),
                `Rotación trimestral (+${winnerEv.compounderScore - victimScore} pts vs ${victim.symbol})`,
                winnerEv.compounderScore,
                winnerThesis,
              );
            }
          }
        }
      }
    }

    // 3) TWO-LAYER BUY ENGINE: (A) Real Dip Reserve Deployment, (B) Calm Core Leader Build
    if (!isLastDay) {
      const currentEquity = computeEquity();
      const reserveFloorUsd = currentEquity * (tacticalReservePct / 100);
      const emergencyFloorUsd = currentEquity * (emergencyFloorPct / 100);

      // Ranked pool of evaluated assets for today
      const evaluatedPool = prepared
        .map((p) => {
          const ev = evalsToday.get(p.symbol);
          const idx = p.timeToIdx.get(dayTs);
          if (!ev || idx === undefined) return null;
          const rsi = p.ctx.rsi14[idx] ?? 50;
          return { asset: p, ev, rsi };
        })
        .filter((x): x is { asset: PreparedAsset; ev: ReturnType<typeof evaluateStrategyAtBar>; rsi: number } => x !== null)
        .sort((a, b) => b.ev.compounderScore - a.ev.compounderScore);

      // (A) REAL DIP DEPLOYMENT: unlock tactical reserve down to emergency floor ONLY on genuine healthy dips
      const realDipCandidates = evaluatedPool
        .filter(({ asset, ev, rsi }) => {
          if (soldToday.has(asset.symbol)) return false;
          if (asset.qualityTier === "B") return false;
          const isAltInConservative =
            isConservative &&
            hasEquityBucket &&
            (asset.assetClass === "CRYPTO" || asset.assetClass === "COMMODITY");
          const maxAssetCapPct = isAltInConservative ? 12 : hardSingleMaxPct;

          const triggeredDip =
            ev.isRealMarketDip ||
            (portfolioDdPct >= 10 &&
              ev.aboveEma200 &&
              (rsi <= 48 || ev.drawdownFrom52wHighPct >= asset.idealDipMinPct * 0.75));
          if (!triggeredDip) return false;

          const existing = openMap.get(asset.symbol);
          if (existing) {
            const daysSinceLastBuy = (dayTs - existing.lastBuyTime) / 86_400;
            const weightPct =
              currentEquity > 0 ? (markPositionValue(existing) / currentEquity) * 100 : 0;
            return (
              existing.tranches < (isMonthlyMode ? 24 : 3) &&
              daysSinceLastBuy >= 15 &&
              weightPct < maxAssetCapPct &&
              (lastKnownClose.get(asset.symbol) ?? 0) <= existing.avgEntryPrice * (isMonthlyMode ? 1.03 : 0.98)
            );
          }
          // New leader on a real dip can enter if we have room
          return openMap.size < Math.min(prepared.length, coreHoldingsCount + 2);
        })
        .sort((a, b) => {
          if (b.ev.pillars.entryPriceScore !== a.ev.pillars.entryPriceScore) {
            return b.ev.pillars.entryPriceScore - a.ev.pillars.entryPriceScore;
          }
          return b.ev.compounderScore - a.ev.compounderScore;
        });

      let deployedDipToday = false;
      if (realDipCandidates.length > 0) {
        const availableFromReserve = Math.max(0, cash - emergencyFloorUsd);
        if (availableFromReserve >= minOrderUsd) {
          const top = realDipCandidates[0];
          const isAltInConservative =
            isConservative &&
            hasEquityBucket &&
            (top.asset.assetClass === "CRYPTO" || top.asset.assetClass === "COMMODITY");
          const maxAssetCapPct = isAltInConservative ? 12 : hardSingleMaxPct;
          const existing = openMap.get(top.asset.symbol);
          const curWeightUsd = existing ? markPositionValue(existing) : 0;
          const roomUsd = Math.max(0, currentEquity * (maxAssetCapPct / 100) - curWeightUsd);
          const tranchePct =
            prepared.length === 1
              ? 30
              : Math.min(isAltInConservative ? 10 : 18, Math.max(8, tacticalReservePct * 0.6));
          const targetTicket = currentEquity * (tranchePct / 100);
          const allocUsd = round2(Math.min(availableFromReserve, roomUsd, targetTicket));

          if (allocUsd >= minOrderUsd) {
            const px = lastKnownClose.get(top.asset.symbol) ?? 0;
            const rawPx = lastKnownRawClose.get(top.asset.symbol) ?? px;
            const reason = existing
              ? `Acumulación en caída real (-${top.ev.drawdownFrom52wHighPct.toFixed(0)}% máx. 52s)`
              : `Compra en caída real (-${top.ev.drawdownFrom52wHighPct.toFixed(0)}% máx. 52s)`;
            const topIdx = top.asset.timeToIdx.get(dayTs);
            const dipThesis =
              topIdx !== undefined
                ? buildCausalProThesis({
                    symbol: top.asset.symbol,
                    assetClass: top.asset.assetClass,
                    idx: topIdx,
                    candles: top.asset.candles,
                    ctx: top.asset.ctx,
                    price: px,
                    supports: top.ev.supports,
                    resistances: top.ev.resistances,
                    drawdown52wPct: top.ev.drawdownFrom52wHighPct,
                    side: "BUY",
                    actionContext: reason,
                    riskRewardRatio: top.ev.riskRewardRatio,
                    compounderScore: top.ev.compounderScore,
                    status: top.ev.status,
                  })
                : undefined;
            buyIntoPosition(top.asset, dayTs, px, rawPx, allocUsd, reason, top.ev.compounderScore, dipThesis);
            deployedDipToday = true;
          }
        }
      }

      // (B) CALM CORE BUILD / MONTHLY DEPOSIT DEPLOYMENT
      if (!deployedDipToday && cash > reserveFloorUsd + minOrderUsd && d - lastCoreBuyDayIdx >= 2) {
        const availableCoreCash = Math.max(0, cash - reserveFloorUsd);

        // Rank core leaders by compounderScore; prefer eligible (compounderScore>=58 && RSI<=68)
        let coreLeaders = evaluatedPool
          .filter((x) => x.ev.isCoreEligible && !soldToday.has(x.asset.symbol))
          .slice(0, coreHoldingsCount);

        // Fallback if very early in a bear/flat market and too few meet score>=58: still deploy calm leaders (RSI<=68)
        if (coreLeaders.length === 0 && (openMap.size === 0 || isMonthlyMode)) {
          coreLeaders = evaluatedPool
            .filter((x) => x.rsi <= 68 && !soldToday.has(x.asset.symbol))
            .slice(0, coreHoldingsCount);
        }

        if (isMonthlyMode && coreLeaders.length > 0) {
          // In Monthly DCA mode, actively deploy fresh monthly deposits into the best healthy leader
          // without blocking small deposits behind lump-sum `3% of equity` thresholds!
          const monthlyPick = coreLeaders
            .filter((x) => {
              const existing = openMap.get(x.asset.symbol);
              const isAltInConservative =
                isConservative &&
                hasEquityBucket &&
                (x.asset.assetClass === "CRYPTO" || x.asset.assetClass === "COMMODITY");
              const capPct = isAltInConservative ? 12 : hardSingleMaxPct;
              const heldUsd = existing ? markPositionValue(existing) : 0;
              const weightPct = currentEquity > 0 ? (heldUsd / currentEquity) * 100 : 0;
              const daysSinceLastBuy = existing ? (dayTs - existing.lastBuyTime) / 86_400 : 999;
              return weightPct < capPct && daysSinceLastBuy >= 10 && x.rsi <= 68;
            })
            .sort((a, b) => {
              // Favor best combination of entry price + quality score, lightly preferring newer/smaller holdings
              const aHeld = openMap.has(a.asset.symbol) ? 1 : 0;
              const bHeld = openMap.has(b.asset.symbol) ? 1 : 0;
              const aScore = a.ev.pillars.entryPriceScore * 0.55 + a.ev.compounderScore * 0.45 + (aHeld === 0 ? 12 : 0);
              const bScore = b.ev.pillars.entryPriceScore * 0.55 + b.ev.compounderScore * 0.45 + (bHeld === 0 ? 12 : 0);
              return bScore - aScore;
            })[0];

          if (monthlyPick) {
            const isAltInConservative =
              isConservative &&
              hasEquityBucket &&
              (monthlyPick.asset.assetClass === "CRYPTO" || monthlyPick.asset.assetClass === "COMMODITY");
            const capPct = isAltInConservative ? 12 : hardSingleMaxPct;
            const existing = openMap.get(monthlyPick.asset.symbol);
            const heldUsd = existing ? markPositionValue(existing) : 0;
            const roomUsd = Math.max(0, currentEquity * (capPct / 100) - heldUsd);
            const stepUsd = Math.min(
              availableCoreCash,
              roomUsd,
              Math.max(monthlyContributionUsd, currentEquity * 0.14),
            );
            const allocUsd = round2(stepUsd);
            if (allocUsd >= minOrderUsd) {
              const px = lastKnownClose.get(monthlyPick.asset.symbol) ?? 0;
              const rawPx = lastKnownRawClose.get(monthlyPick.asset.symbol) ?? px;
              const reason = existing
                ? `Aporte mensual · Acumulación (Score ${monthlyPick.ev.compounderScore}/100)`
                : `Aporte mensual · Oportunidad (Score ${monthlyPick.ev.compounderScore}/100)`;
              const mpIdx = monthlyPick.asset.timeToIdx.get(dayTs);
              const mpThesis =
                mpIdx !== undefined
                  ? buildCausalProThesis({
                      symbol: monthlyPick.asset.symbol,
                      assetClass: monthlyPick.asset.assetClass,
                      idx: mpIdx,
                      candles: monthlyPick.asset.candles,
                      ctx: monthlyPick.asset.ctx,
                      price: px,
                      supports: monthlyPick.ev.supports,
                      resistances: monthlyPick.ev.resistances,
                      drawdown52wPct: monthlyPick.ev.drawdownFrom52wHighPct,
                      side: "BUY",
                      actionContext: reason,
                      riskRewardRatio: monthlyPick.ev.riskRewardRatio,
                      compounderScore: monthlyPick.ev.compounderScore,
                      status: monthlyPick.ev.status,
                    })
                  : undefined;
              buyIntoPosition(
                monthlyPick.asset,
                dayTs,
                px,
                rawPx,
                allocUsd,
                reason,
                monthlyPick.ev.compounderScore,
                mpThesis,
              );
              lastCoreBuyDayIdx = d;
            }
          }
        } else if (coreLeaders.length > 0) {
          // Real institutional asset-class bucket weights (e.g. 60/30/10 on Dalio/Conservative mixed)
          const targetSharesPct = computeCoreTargetWeights(
            coreLeaders,
            coreTargetPct,
            investorStrategy,
            String(riskProfile),
          );

          // Find the most underweight core leader not yet filled
          let bestTarget: {
            asset: PreparedAsset;
            ev: ReturnType<typeof evaluateStrategyAtBar>;
            deficitUsd: number;
            targetUsd: number;
          } | null = null;

          for (let k = 0; k < coreLeaders.length; k++) {
            const { asset, ev } = coreLeaders[k];
            const rawSharePct = targetSharesPct[k];
            const isAltInConservative =
              isConservative &&
              hasEquityBucket &&
              (asset.assetClass === "CRYPTO" || asset.assetClass === "COMMODITY");
            const cappedSharePct = Math.min(
              isAltInConservative ? 12 : maxSingleCoreWeightPct,
              rawSharePct,
            );
            const targetUsd = currentEquity * (cappedSharePct / 100);
            const existing = openMap.get(asset.symbol);
            const heldUsd = existing ? markPositionValue(existing) : 0;
            const deficitUsd = targetUsd - heldUsd;

            // Avoid topping up tiny residuals (<3% of equity) or adding too soon to the same holding
            const daysSinceLastBuy = existing ? (dayTs - existing.lastBuyTime) / 86_400 : 999;
            if (existing && daysSinceLastBuy < 10) continue;
            if (deficitUsd < currentEquity * 0.03) continue;

            if (!bestTarget || deficitUsd > bestTarget.deficitUsd) {
              bestTarget = { asset, ev, deficitUsd, targetUsd };
            }
          }

          if (bestTarget) {
            const isSingleAsset = prepared.length === 1;
            const maxStepPct = isSingleAsset ? 28 : Math.max(12, maxSingleCoreWeightPct);
            const stepUsd = Math.min(
              availableCoreCash,
              bestTarget.deficitUsd,
              currentEquity * (maxStepPct / 100),
            );
            const allocUsd = round2(stepUsd);
            if (allocUsd >= minOrderUsd) {
              const px = lastKnownClose.get(bestTarget.asset.symbol) ?? 0;
              const rawPx = lastKnownRawClose.get(bestTarget.asset.symbol) ?? px;
              const existing = openMap.get(bestTarget.asset.symbol);
              const reason = existing
                ? `Completando Core (${bestTarget.asset.qualityTier} · Score ${bestTarget.ev.compounderScore})`
                : `Core ${bestTarget.asset.qualityTier} · Study ${bestTarget.ev.compounderScore}/100`;
              const coreIdx = bestTarget.asset.timeToIdx.get(dayTs);
              const coreThesis =
                coreIdx !== undefined
                  ? buildCausalProThesis({
                      symbol: bestTarget.asset.symbol,
                      assetClass: bestTarget.asset.assetClass,
                      idx: coreIdx,
                      candles: bestTarget.asset.candles,
                      ctx: bestTarget.asset.ctx,
                      price: px,
                      supports: bestTarget.ev.supports,
                      resistances: bestTarget.ev.resistances,
                      drawdown52wPct: bestTarget.ev.drawdownFrom52wHighPct,
                      side: "BUY",
                      actionContext: reason,
                      riskRewardRatio: bestTarget.ev.riskRewardRatio,
                      compounderScore: bestTarget.ev.compounderScore,
                      status: bestTarget.ev.status,
                    })
                  : undefined;
              buyIntoPosition(
                bestTarget.asset,
                dayTs,
                px,
                rawPx,
                allocUsd,
                reason,
                bestTarget.ev.compounderScore,
                coreThesis,
              );
              lastCoreBuyDayIdx = d;
            }
          }
        }
      }
    }

    // 4) On last day: FIRST capture live open positions + cash & equity curve point (no 100% cash spike!),
    // THEN record YEAR_END / END_OF_DATA valuation rows in `trades` / `perAssetStats`.
    let strategyEquity: number;
    let bhEquity = 0;
    let openCountForPoint = openMap.size;
    let cashForPoint = cash;

    if (isLastDay) {
      finalCashUsd = round2(cash);
      finalOpenPositions = [];
      let investedLiveUsd = 0;

      for (const pos of openMap.values()) {
        const asset = assetBySymbol.get(pos.symbol);
        const px = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
        const grossPnl = (px - pos.avgEntryPrice) * pos.shares;
        const estExitFee = pos.shares * px * feeRate;
        const unrealizedPnlUsd = round2(
          Math.max(-pos.totalCostUsd, grossPnl - pos.totalEntryFeesUsd - estExitFee),
        );
        const unrealizedPnlPct =
          pos.totalCostUsd > 0 ? round2((unrealizedPnlUsd / pos.totalCostUsd) * 100) : 0;
        const notionalUsd = round2(pos.shares * pos.avgEntryPrice);

        investedLiveUsd += Math.max(0, pos.totalCostUsd + unrealizedPnlUsd);
        finalOpenPositions.push({
          symbol: pos.symbol,
          market: asset?.market ?? "USA",
          assetClass: pos.assetClass,
          entryTime: pos.entryTime,
          entryDate: pos.entryDate,
          avgEntryPrice: round2(pos.avgEntryPrice),
          currentPrice: round2(px),
          shares: pos.shares,
          allocatedUsd: round2(pos.totalCostUsd),
          entryFeeUsd: pos.totalEntryFeesUsd,
          notionalUsd,
          unrealizedPnlUsd,
          unrealizedPnlPct,
          tranches: pos.tranches,
          entryReason: pos.entryReason,
          compounderScore: pos.lastCompounderScore,
        });
      }

      strategyEquity = cash + investedLiveUsd;
      openCountForPoint = openMap.size;
      cashForPoint = cash;

      for (const p of prepared) {
        const mark = lastKnownClose.get(p.symbol) ?? p.bhInitialClose;
        const sh = bhSharesMap.get(p.symbol) ?? p.bhShares;
        bhEquity += sh * mark * (1 - feeRate);
      }

      isClosingLastDayBookkeeping = true;
      const eodReason: SimulatedPortfolioTrade["exitReason"] =
        toTime !== undefined ? "YEAR_END" : "END_OF_DATA";
      for (const pos of Array.from(openMap.values())) {
        const closePx = lastKnownClose.get(pos.symbol) ?? pos.avgEntryPrice;
        const closeRawPx = lastKnownRawClose.get(pos.symbol) ?? closePx;
        sellFromPosition(pos, dayTs, closePx, closeRawPx, 1.0, eodReason);
      }
    } else {
      strategyEquity = computeEquity();
      for (const p of prepared) {
        const mark = lastKnownClose.get(p.symbol) ?? p.bhInitialClose;
        const sh = bhSharesMap.get(p.symbol) ?? p.bhShares;
        bhEquity += sh * mark;
      }
    }

    // 5) Record daily equity curve vs equal-weight Buy & Hold
    if (strategyEquity > peakStrategy) peakStrategy = strategyEquity;
    const ddPct = peakStrategy > 0 ? ((peakStrategy - strategyEquity) / peakStrategy) * 100 : 0;
    if (ddPct > maxStrategyDd) maxStrategyDd = ddPct;

    if (bhEquity > peakBh) peakBh = bhEquity;
    const bhDdPct = peakBh > 0 ? ((peakBh - bhEquity) / peakBh) * 100 : 0;
    if (bhDdPct > maxBhDd) maxBhDd = bhDdPct;

    const cashPct = strategyEquity > 0 ? (cashForPoint / strategyEquity) * 100 : 100;
    const peakCashVal = Math.max(cashForPoint, dayPeakCashUsd);
    const intradayPeakCashPct =
      strategyEquity > 0 ? round2(Math.min(100, (peakCashVal / strategyEquity) * 100)) : 100;
    cashPctSum += cashPct;
    if (cashPct >= 50) daysAbove50Cash++;

    let cashEventSummary: string | undefined;
    if (daySoldProceedsUsd > 0) {
      const sList = Array.from(new Set(daySoldSymbols)).join(", ");
      const bList = Array.from(new Set(dayBoughtSymbols)).join(", ");
      if (dayBoughtUsd > 0) {
        cashEventSummary = `Vendió ${sList} (liberó hasta ${intradayPeakCashPct.toFixed(0)}% efectivo) → compró ${bList}`;
      } else {
        cashEventSummary = `Vendió ${sList} → pasó a ${cashPct.toFixed(0)}% en efectivo`;
      }
    }

    curve.push({
      time: dayTs,
      date: dateStr(dayTs),
      strategyEquity: round2(strategyEquity),
      buyAndHoldEquity: round2(bhEquity),
      cashUsd: round2(cashForPoint),
      cashPct: round2(cashPct),
      intradayPeakCashPct,
      soldProceedsUsd: daySoldProceedsUsd > 0 ? round2(daySoldProceedsUsd) : undefined,
      boughtUsd: dayBoughtUsd > 0 ? round2(dayBoughtUsd) : undefined,
      cashEventSummary,
      contributedUsd: isMonthlyMode ? round2(totalContributedUsd) : undefined,
      drawdownPct: round2(ddPct),
      buyAndHoldDrawdownPct: round2(bhDdPct),
      openPositions: openCountForPoint,
    });
  }

  // Finalize final month entry in monthly DCA mode
  if (isMonthlyMode && timeline.length > 0) {
    const lastPt = curve[curve.length - 1];
    const boughtSummary =
      activeMonthBuys.length > 0
        ? `Compró ${Array.from(new Set(activeMonthBuys.map((b) => b.symbol))).join(", ")} ($${round2(activeMonthBuys.reduce((s, b) => s + b.amountUsd, 0)).toFixed(0)})`
        : `Guardó los $${activeMonthDeposited.toFixed(0)} en efectivo esperando mejor precio`;
    monthlyPlanHistory.push({
      month: activeMonthKey,
      depositedUsd: round2(activeMonthDeposited),
      totalContributedUsd: round2(totalContributedUsd),
      bought: activeMonthBuys,
      action: activeMonthBuys.length > 0 ? "BUY" : "HOLD_CASH",
      summary: boughtSummary,
      endEquityUsd: lastPt?.strategyEquity ?? round2(cash),
      endCashUsd: lastPt?.cashUsd ?? round2(cash),
      endCashPct: lastPt?.cashPct ?? 100,
    });
  }

  const finalPoint = curve[curve.length - 1];
  const baseCapitalRef = isMonthlyMode ? totalContributedUsd : initialCapital;
  const finalStrategy = finalPoint?.strategyEquity ?? baseCapitalRef;
  const finalBh = finalPoint?.buyAndHoldEquity ?? baseCapitalRef;
  const netReturnUsd = round2(finalStrategy - baseCapitalRef);
  const netReturnPct =
    baseCapitalRef > 0 ? round2(((finalStrategy - baseCapitalRef) / baseCapitalRef) * 100) : 0;
  const bhReturnUsd = round2(finalBh - baseCapitalRef);
  const bhReturnPct =
    baseCapitalRef > 0 ? round2(((finalBh - baseCapitalRef) / baseCapitalRef) * 100) : 0;

  const spanYears =
    timeline.length >= 2
      ? Math.max(0.1, (timeline[timeline.length - 1] - timeline[0]) / (365.25 * 86_400))
      : years;

  const strategyCagr =
    finalStrategy > 0 && baseCapitalRef > 0
      ? round2((Math.pow(finalStrategy / baseCapitalRef, 1 / spanYears) - 1) * 100)
      : -100;
  const bhCagr =
    finalBh > 0 && baseCapitalRef > 0
      ? round2((Math.pow(finalBh / baseCapitalRef, 1 / spanYears) - 1) * 100)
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

  const dividendReturnUsd = round2(totalDividendUsd);
  const dividendReturnPct =
    baseCapitalRef > 0 ? round2((totalDividendUsd / baseCapitalRef) * 100) : 0;
  const priceReturnUsd = round2(netReturnUsd - dividendReturnUsd);
  const priceReturnPct = round2(netReturnPct - dividendReturnPct);

  let bhDivSumUsd = 0;
  for (const p of prepared) {
    const endAdj = lastKnownClose.get(p.symbol) ?? p.bhInitialClose;
    const endRaw = lastKnownRawClose.get(p.symbol) ?? endAdj;
    if (isMonthlyMode) {
      const shAdj = bhSharesMap.get(p.symbol) ?? 0;
      const shRaw = bhRawShareRefMap.get(p.symbol) ?? 0;
      const endAdjVal = shAdj * endAdj;
      const endRawVal = shRaw * endRaw;
      bhDivSumUsd += Math.max(0, endAdjVal - endRawVal);
    } else {
      const startBar = p.candles[p.firstVisibleIdx];
      const startRaw = startBar?.rawClose ?? p.bhInitialClose;
      const totM = p.bhInitialClose > 0 ? endAdj / p.bhInitialClose : 1;
      const pxM = startRaw > 0 ? endRaw / startRaw : totM;
      const dPct = totM > 0 && pxM > 0 ? Math.max(0, totM / pxM - 1) : 0;
      bhDivSumUsd += perAssetBhCapital * dPct;
    }
  }
  const bhDividendReturnUsd = round2(bhDivSumUsd);
  const bhDividendReturnPct =
    baseCapitalRef > 0 ? round2((bhDivSumUsd / baseCapitalRef) * 100) : 0;
  const bhPriceReturnUsd = round2(bhReturnUsd - bhDividendReturnUsd);
  const bhPriceReturnPct = round2(bhReturnPct - bhDividendReturnPct);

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
      priceReturnUsd,
      priceReturnPct,
      dividendReturnUsd,
      dividendReturnPct,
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
      priceReturnUsd: bhPriceReturnUsd,
      priceReturnPct: bhPriceReturnPct,
      dividendReturnUsd: bhDividendReturnUsd,
      dividendReturnPct: bhDividendReturnPct,
      cagrPct: bhCagr,
      maxDrawdownPct: round2(maxBhDd),
    },
    alphaPct: round2(netReturnPct - bhReturnPct),
    drawdownReductionPct: round2(maxBhDd - maxStrategyDd),
    monthlyContributionUsd: round2(monthlyContributionUsd),
    totalContributedUsd: round2(baseCapitalRef),
    monthlyPlanHistory,
    finalCashUsd,
    finalOpenPositions,
    equityCurve: downsampleCurve(curve, 260),
    trades: trades.slice(-250).reverse(),
    chartEvents: chartEvents.slice(-300),
    perAssetStats,
  };
}

/**
 * Runs genuine year-by-year isolated Low-Turnover Institutional Buy & Hold simulations starting fresh
 * at `initialCapital` (or `monthlyContributionUsd` per month) on January 1 of each calendar year,
 * physically discarding every candle after Dec 31 so zero future information can ever leak into decisions.
 */
export function simulateCalendarYears(params: {
  assets: SimulationAssetInput[];
  years: number[];
  initialCapital: number;
  monthlyContributionUsd?: number;
  investorStrategy: InvestorStrategyId;
  riskProfile: RiskProfile | string;
  minCashReservePct: number;
  allocationPct: number;
  maxOpenPositions: number;
  feePct?: number;
}): AnnualBacktestReport[] {
  const currentUtcYear = new Date().getUTCFullYear();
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
      monthlyContributionUsd: params.monthlyContributionUsd,
      investorStrategy: params.investorStrategy,
      riskProfile: params.riskProfile,
      minCashReservePct: params.minCashReservePct,
      allocationPct: params.allocationPct,
      maxOpenPositions: params.maxOpenPositions,
      feePct: params.feePct,
    });
    return {
      year,
      initialCapital:
        params.monthlyContributionUsd && params.monthlyContributionUsd > 0
          ? simulation.totalContributedUsd
          : params.initialCapital,
      isYearToDate: year >= currentUtcYear,
      simulation,
    };
  });
}
