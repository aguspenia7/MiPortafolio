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
    // Small wiggle so RSI isn't flat 100/0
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

describe("Autonomous 24/7 Portfolio Decision Engine", () => {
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

  it("enforces long-only Spot x1 rules on conservative S&P 500 & Bonds portfolio", () => {
    const plan = decidePortfolioActions({
      config: {
        id: "preset-sp500-bonds",
        symbols: ["SPY", "TLT"],
        allowShorts: false,
        riskProfile: "CONSERVADOR",
        maxOpenPositions: 2,
        maxLeverage: 1,
        autoLeverage: false,
      },
      openPositions: [],
      activeSignals: [
        makeSignal({ symbol: "NVDA", side: "LONG", signalScore: 95 }), // excluded ticker
        makeSignal({ symbol: "SPY", side: "SHORT", signalScore: 90 }), // excluded side
      ],
      regimes: {
        SPY: makeRegime({ symbol: "SPY", trendScore: 62, rsi14: 58 }),
        TLT: makeRegime({ symbol: "TLT", trendScore: -40, regime: "BEARISH", rsi14: 35 }),
      },
    });

    expect(plan.opens).toHaveLength(1);
    expect(plan.opens[0].symbol).toBe("SPY");
    expect(plan.opens[0].side).toBe("LONG");
    expect(plan.opens[0].leverage).toBe(1);
    expect(plan.opens[0].source).toBe("MOMENTUM_ROTATION");
  });

  it("holds cash defensively when a long-only portfolio sees only bearish assets", () => {
    const plan = decidePortfolioActions({
      config: {
        id: "preset-sp500-bonds",
        symbols: ["SPY", "TLT"],
        allowShorts: false,
        riskProfile: "CONSERVADOR",
        maxOpenPositions: 2,
        maxLeverage: 1,
        autoLeverage: false,
      },
      openPositions: [],
      activeSignals: [],
      regimes: {
        SPY: makeRegime({ symbol: "SPY", trendScore: -45, regime: "BEARISH" }),
        TLT: makeRegime({ symbol: "TLT", trendScore: -35, regime: "BEARISH" }),
      },
    });

    expect(plan.opens).toHaveLength(0);
    expect(plan.closes).toHaveLength(0);
    expect(plan.summary).toContain("HOLD");
  });

  it("closes on opposite validated signal and rotates a stagnant laggard for a stronger opportunity", () => {
    const nowMs = Date.UTC(2026, 5, 1, 12, 0, 0);
    const plan = decidePortfolioActions({
      config: {
        id: "preset-ai",
        symbols: ["NVDA", "AMD", "PLTR"],
        allowShorts: true,
        riskProfile: "AGRESIVO",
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
          openedAtMs: nowMs - 24 * 60 * 60_000,
        },
        {
          id: "pos-2",
          symbol: "AMD",
          side: "LONG",
          patternId: "dual_momentum_rotator",
          signalScore: 55,
          currentPrice: 150,
          unrealizedPnlPct: -0.5,
          openedAtMs: nowMs - 24 * 60 * 60_000,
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
    expect(plan.opens.some((o) => o.symbol === "PLTR" && o.leverage === 5)).toBe(true);

    // Rotation test when full with NO counter-signal
    const rotPlan = decidePortfolioActions({
      config: {
        id: "preset-ai",
        symbols: ["AMD", "PLTR"],
        allowShorts: true,
        riskProfile: "AGRESIVO",
        maxOpenPositions: 1,
        maxLeverage: 5,
        autoLeverage: true,
      },
      openPositions: [
        {
          id: "pos-weak",
          symbol: "AMD",
          side: "LONG",
          patternId: "dual_momentum_rotator",
          signalScore: 55,
          currentPrice: 150,
          unrealizedPnlPct: -0.8,
          openedAtMs: nowMs - 20 * 60 * 60_000,
        },
      ],
      activeSignals: [
        makeSignal({
          signalKey: "pltr-top",
          symbol: "PLTR",
          side: "LONG",
          signalScore: 84,
          recommendedLeverage: 5,
        }),
      ],
      regimes: {},
      nowMs,
    });

    expect(rotPlan.closes).toHaveLength(1);
    expect(rotPlan.closes[0].reason).toBe("ROTATION");
    expect(rotPlan.closes[0].symbol).toBe("AMD");
    expect(rotPlan.opens).toHaveLength(1);
    expect(rotPlan.opens[0].symbol).toBe("PLTR");
  });
});
