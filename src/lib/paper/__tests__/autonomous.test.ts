import { describe, expect, it } from "vitest";
import {
  AssetRegimeSnapshot,
  computeAssetRegime,
  decidePortfolioActions,
  getAnnualCycleProgress,
} from "@/lib/paper/autonomous";
import type { RadarSignal } from "@/lib/radar/evaluator";
import type { Candle } from "@/lib/types";

function makeTrendCandles(count: number, start: number, step: number): Candle[] {
  const out: Candle[] = [];
  let px = start;
  const baseTime = Math.floor(Date.UTC(2026, 0, 1) / 1000);
  for (let i = 0; i < count; i++) {
    const open = px;
    const wiggle = i % 5 === 0 ? -step * 0.4 : step * 1.15;
    const close = Math.max(1, open + wiggle);
    const high = Math.max(open, close) + Math.abs(step) * 0.6;
    const low = Math.max(0.5, Math.min(open, close) - Math.abs(step) * 0.6);
    out.push({
      time: baseTime + i * 14400,
      open,
      high,
      low,
      close,
      volume: 1000,
    });
    px = close;
  }
  return out;
}

function makeSignal(overrides: Partial<RadarSignal>): RadarSignal {
  return {
    signalKey: "sig-1",
    symbol: "NVDA",
    market: "USA",
    timeframe: "4h",
    patternId: "ema_cross",
    patternName: "Cruce Alcista EMA",
    category: "TENDENCIA",
    side: "LONG",
    description: "desc",
    triggerReason: "reason",
    signalTime: 1700000000,
    barsAgo: 0,
    currentPrice: 120,
    entryPrice: 120,
    stopLoss: 112,
    takeProfit: 138,
    stopLossPct: 6.6,
    takeProfitPct: 15,
    riskRewardRatio: 2.25,
    winRatePct: 66,
    wilsonWinRatePct: 58,
    totalTrades: 22,
    winningTrades: 15,
    losingTrades: 7,
    profitFactor: 2.1,
    netReturnPct: 45,
    maxDrawdownPct: 8,
    year1WinRatePct: 64,
    year2WinRatePct: 68,
    consistentBothYears: true,
    signalScore: 80,
    qualityGrade: "A",
    recommendedLeverage: 5,
    liveVenue: "HYPERLIQUID_24_7",
    recentOutcomes: ["WON", "WON", "LOST"],
    barsTested: 1000,
    historyDays: 730,
    ...overrides,
  };
}

function makeRegime(overrides: Partial<AssetRegimeSnapshot>): AssetRegimeSnapshot {
  return {
    symbol: "SPY",
    market: "USA",
    timeframe: "4h",
    currentPrice: 550,
    liveVenue: "HYPERLIQUID_24_7",
    ema20: 540,
    ema50: 525,
    ema200: 500,
    rsi14: 60,
    atr: 6,
    atrPct: 1.1,
    ret20Pct: 4.5,
    ret60Pct: 9.2,
    trendScore: 68,
    regime: "BULLISH",
    ...overrides,
  };
}

describe("Liquidity-Preserving Opportunity Decision Engine", () => {
  it("computes annual cycle progress accurately across calendar dates", () => {
    const start = getAnnualCycleProgress(new Date(Date.UTC(2026, 0, 1, 12, 0, 0)));
    expect(start.year).toBe(2026);
    expect(start.dayOfYear).toBe(1);
    expect(start.totalDaysInYear).toBe(365);
    expect(start.daysRemaining).toBe(364);

    const end = getAnnualCycleProgress(new Date(Date.UTC(2026, 11, 31, 20, 0, 0)));
    expect(end.dayOfYear).toBe(365);
    expect(end.daysRemaining).toBe(0);
    expect(end.progressPct).toBe(100);
  });

  it("classifies strictly causal bullish vs bearish asset regimes", () => {
    const bullCandles = makeTrendCandles(240, 100, 0.8);
    const bull = computeAssetRegime(bullCandles, {
      symbol: "SPY",
      market: "USA",
      timeframe: "4h",
    });
    expect(bull).not.toBeNull();
    expect(bull!.regime).toBe("BULLISH");
    expect(bull!.trendScore).toBeGreaterThan(25);

    const bearCandles = makeTrendCandles(240, 400, -0.8);
    const bear = computeAssetRegime(bearCandles, {
      symbol: "TLT",
      market: "USA",
      timeframe: "4h",
    });
    expect(bear).not.toBeNull();
    expect(bear!.regime).toBe("BEARISH");
    expect(bear!.trendScore).toBeLessThan(-25);
  });

  it("does NOT chase extended assets blindly — waits in cash for genuine pullbacks or validated signals", () => {
    const plan = decidePortfolioActions({
      config: {
        id: "preset-sp500-bonds",
        symbols: ["SPY", "TLT"],
        allowShorts: false,
        riskProfile: "CONSERVADOR",
        minCashReservePct: 30,
        cashBalance: 10000,
        equityUsd: 10000,
        allocationPct: 20,
        maxOpenPositions: 4,
        maxLeverage: 1,
        autoLeverage: false,
      },
      openPositions: [],
      activeSignals: [],
      regimes: {
        // Extended above EMA50 with RSI 66 -> should WAIT, not buy blindly!
        SPY: makeRegime({
          symbol: "SPY",
          currentPrice: 560,
          ema50: 525,
          ema200: 500,
          rsi14: 66,
          ret20Pct: 8.5,
        }),
        TLT: makeRegime({ symbol: "TLT", trendScore: -35, regime: "BEARISH", rsi14: 38 }),
      },
    });

    expect(plan.opens).toHaveLength(0);
    expect(plan.preservedCashPct).toBe(100);
    expect(plan.summary).toContain("HOLD");
  });

  it("enforces minCashReservePct and buys only disciplined pullback opportunities", () => {
    const plan = decidePortfolioActions({
      config: {
        id: "preset-balanced-6040",
        symbols: ["SPY", "TLT", "GOLD"],
        allowShorts: false,
        riskProfile: "CONSERVADOR",
        minCashReservePct: 40,
        cashBalance: 4100, // Only $100 above 40% floor ($4000)
        equityUsd: 10000,
        allocationPct: 20,
        maxOpenPositions: 5,
        maxLeverage: 1,
        autoLeverage: false,
      },
      openPositions: [],
      activeSignals: [
        makeSignal({ signalKey: "sig-spy", symbol: "SPY", signalScore: 84 }),
        makeSignal({ signalKey: "sig-gold", symbol: "GOLD", signalScore: 80 }),
      ],
      regimes: {},
    });

    // Only $100 deployable -> opens at most 1 entry and NEVER breaches 40% cash floor
    expect(plan.opens.length).toBeLessThanOrEqual(1);
    expect(plan.preservedCashUsd).toBeGreaterThanOrEqual(4000);
    expect(plan.preservedCashPct).toBeGreaterThanOrEqual(40);
  });

  it("closes on opposite validated signal and rotates a stagnant laggard for an elite opportunity", () => {
    const nowMs = Date.UTC(2026, 5, 1, 12, 0, 0);
    const plan = decidePortfolioActions({
      config: {
        id: "preset-ai",
        symbols: ["NVDA", "AMD", "PLTR"],
        allowShorts: true,
        riskProfile: "AGRESIVO",
        minCashReservePct: 15,
        cashBalance: 5000,
        equityUsd: 10000,
        allocationPct: 18,
        maxOpenPositions: 2,
        maxLeverage: 5,
        autoLeverage: true,
      },
      openPositions: [
        {
          id: "pos-1",
          symbol: "NVDA",
          side: "LONG",
          patternId: "dual_momentum_rotator",
          signalScore: 60,
          currentPrice: 120,
          unrealizedPnlPct: 3.5,
          openedAtMs: nowMs - 30 * 60 * 60_000,
        },
        {
          id: "pos-2",
          symbol: "AMD",
          side: "LONG",
          patternId: "dual_momentum_rotator",
          signalScore: 55,
          currentPrice: 150,
          unrealizedPnlPct: -0.5,
          openedAtMs: nowMs - 30 * 60 * 60_000,
        },
      ],
      activeSignals: [
        makeSignal({
          signalKey: "nvda-short",
          symbol: "NVDA",
          side: "SHORT",
          signalScore: 74,
          recommendedLeverage: 3,
        }),
        makeSignal({
          signalKey: "pltr-long",
          symbol: "PLTR",
          side: "LONG",
          signalScore: 86,
          recommendedLeverage: 5,
        }),
      ],
      regimes: {},
      nowMs,
    });

    expect(plan.closes.some((c) => c.symbol === "NVDA" && c.reason === "REBALANCE_EXIT")).toBe(
      true,
    );
    expect(plan.opens.some((o) => o.symbol === "PLTR")).toBe(true);
  });
});
