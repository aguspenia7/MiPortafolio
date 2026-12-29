import { describe, expect, it } from "vitest";
import { runBacktest } from "@/lib/backtest/engine";
import {
  computeCausalPivots,
  computeEMA,
  computeRSI,
  computeSMA,
  computeWMA,
} from "@/lib/backtest/indicators";
import { evaluateRuleGroup, precomputeIndicators } from "@/lib/backtest/rules";
import { StrategyConfig } from "@/lib/backtest/types";
import { Candle } from "@/lib/types";

function makeCandles(
  rows: Array<{ open: number; high: number; low: number; close: number; volume?: number }>,
  startSec = 1_700_000_000,
  stepSec = 3600,
): Candle[] {
  return rows.map((r, i) => ({
    time: startSec + i * stepSec,
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: r.volume ?? 100,
  }));
}

function baseConfig(overrides: Partial<StrategyConfig> = {}): StrategyConfig {
  return {
    symbol: "TESTUSDT",
    market: "CRYPTO",
    timeframe: "1h",
    fromDate: "2024-01-01",
    toDate: "2024-02-01",
    initialCapital: 1000,
    positionSizePct: 100,
    feePct: 0,
    longEnabled: true,
    longLogic: "AND",
    longRules: [],
    shortEnabled: false,
    shortLogic: "AND",
    shortRules: [],
    stopLossPct: 5,
    takeProfitPct: 10,
    trailingStop: false,
    trailingPct: 3,
    ...overrides,
  };
}

describe("Pure TypeScript indicators", () => {
  it("computes SMA, EMA, and WMA accurately", () => {
    const candles = makeCandles([
      { open: 10, high: 10, low: 10, close: 10 },
      { open: 20, high: 20, low: 20, close: 20 },
      { open: 30, high: 30, low: 30, close: 30 },
      { open: 40, high: 40, low: 40, close: 40 },
    ]);

    const sma = computeSMA(candles, 3);
    expect(sma).toEqual([null, null, 20, 30]);

    const ema = computeEMA(candles, 3);
    expect(ema[0]).toBeNull();
    expect(ema[1]).toBeNull();
    expect(ema[2]).toBeCloseTo(20, 6);
    // k = 2 / (3 + 1) = 0.5 -> 40*0.5 + 20*0.5 = 30
    expect(ema[3]).toBeCloseTo(30, 6);

    const wma = computeWMA(candles, 3);
    expect(wma[0]).toBeNull();
    expect(wma[1]).toBeNull();
    // (10*1 + 20*2 + 30*3) / 6 = 140/6
    expect(wma[2]).toBeCloseTo(140 / 6, 6);
    // (20*1 + 30*2 + 40*3) / 6 = 200/6
    expect(wma[3]).toBeCloseTo(200 / 6, 6);
  });

  it("computes RSI boundary values correctly", () => {
    const rising = makeCandles(
      Array.from({ length: 20 }, (_, i) => {
        const p = 100 + i;
        return { open: p, high: p, low: p, close: p };
      }),
    );
    const rsiUp = computeRSI(rising, 14);
    expect(rsiUp[13]).toBeNull();
    expect(rsiUp[14]).toBe(100);

    const falling = makeCandles(
      Array.from({ length: 20 }, (_, i) => {
        const p = 200 - i;
        return { open: p, high: p, low: p, close: p };
      }),
    );
    const rsiDown = computeRSI(falling, 14);
    expect(rsiDown[14]).toBe(0);
  });

  it("detects S/R pivots strictly causally (zero look-ahead bias)", () => {
    // Low pivot at index 3 (price 80) with leftBars=2, rightBars=2
    // MUST NOT appear until index 5 (3 + 2)
    const candles = makeCandles([
      { open: 100, high: 102, low: 98, close: 100 },
      { open: 100, high: 101, low: 95, close: 96 },
      { open: 96, high: 97, low: 90, close: 91 },
      { open: 91, high: 93, low: 80, close: 85 }, // pivot low candidate
      { open: 85, high: 92, low: 84, close: 91 },
      { open: 91, high: 95, low: 89, close: 94 }, // confirmation bar (i = 3 + 2 = 5)
    ]);

    const snaps = computeCausalPivots(candles, 2, 2);
    expect(snaps[3].supports).toEqual([]);
    expect(snaps[4].supports).toEqual([]);
    expect(snaps[5].supports).toEqual([80]);
  });
});

describe("Rule evaluation AND/OR logic", () => {
  it("evaluates AND vs OR properly", () => {
    const candles = makeCandles(
      Array.from({ length: 20 }, (_, i) => {
        const p = 100 + i; // uptrend -> RSI 100, fast EMA > slow EMA
        return { open: p, high: p, low: p, close: p };
      }),
    );

    const rules = [
      {
        id: "r1",
        type: "MA_CROSS" as const,
        fastType: "EMA" as const,
        fastPeriod: 3,
        slowType: "EMA" as const,
        slowPeriod: 10,
        condition: "ABOVE" as const, // TRUE
      },
      {
        id: "r2",
        type: "RSI_LEVEL" as const,
        period: 14,
        operator: "LT" as const,
        threshold: 30, // FALSE (RSI is 100)
      },
    ];

    const cfg = baseConfig({ longRules: rules });
    const { cache } = precomputeIndicators(candles, cfg);

    expect(evaluateRuleGroup(19, candles, rules, "AND", cache).triggered).toBe(false);
    const orRes = evaluateRuleGroup(19, candles, rules, "OR", cache);
    expect(orRes.triggered).toBe(true);
    expect(orRes.reasons.length).toBe(1);
  });
});

describe("Bar-by-bar simulator", () => {
  it("resolves ambiguous intrabar SL & TP conservatively (SL first)", () => {
    const candles = makeCandles(
      [
        // Warmup bars rising slightly
        ...Array.from({ length: 20 }, (_, i) => {
          const p = 100 + i * 0.5;
          return { open: p, high: p + 0.2, low: p - 0.2, close: p };
        }),
        // Entry bar (index 20): RSI = 100 -> enters LONG at close = 110
        { open: 109.5, high: 110.2, low: 109.4, close: 110 },
        // Ambiguous bar (index 21): touches BOTH SL (-5% = 104.5) and TP (+10% = 121)
        { open: 110, high: 125, low: 100, close: 115 },
      ],
    );

    const cfg = baseConfig({
      stopLossPct: 5,
      takeProfitPct: 10,
      feePct: 0,
      longRules: [
        {
          id: "entry",
          type: "RSI_LEVEL",
          period: 14,
          operator: "GT",
          threshold: 70,
        },
      ],
    });

    const result = runBacktest(candles, candles[20].time, cfg);
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0].exitReason).toBe("SL");
    expect(result.trades[0].exitPrice).toBeCloseTo(104.5, 4);
    expect(result.metrics.losingTrades).toBe(1);
    expect(result.metrics.netReturnPct).toBeCloseTo(-5, 2);
  });

  it("activates trailing stop and locks in profit with TRAILING_SL", () => {
    const candles = makeCandles([
      ...Array.from({ length: 20 }, (_, i) => {
        const p = 100 + i;
        return { open: p, high: p, low: p, close: p };
      }),
      // Index 20: enters LONG at 120 (SL = 120*0.95=114, TP = 120*1.5=180)
      { open: 120, high: 120, low: 120, close: 120 },
      // Index 21: spikes to high 150 -> trailing SL moves to 150 * 0.95 = 142.5
      { open: 121, high: 150, low: 120, close: 148 },
      // Index 22: pulls back to low 140 -> triggers TRAILING_SL at 142.5
      { open: 148, high: 149, low: 140, close: 141 },
    ]);

    const cfg = baseConfig({
      stopLossPct: 5,
      takeProfitPct: 50,
      trailingStop: true,
      trailingPct: 5,
      feePct: 0,
      longRules: [
        {
          id: "entry",
          type: "RSI_LEVEL",
          period: 14,
          operator: "GT",
          threshold: 70,
        },
      ],
    });

    const result = runBacktest(candles, candles[20].time, cfg);
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0].exitReason).toBe("TRAILING_SL");
    expect(result.trades[0].exitPrice).toBeCloseTo(142.5, 4);
    expect(result.trades[0].pnlUsd).toBeGreaterThan(0);
    expect(result.metrics.winningTrades).toBe(1);
  });

  it("executes SHORT trades and applies fees and position size % accurately", () => {
    const candles = makeCandles([
      // Falling market -> RSI = 0 -> triggers SHORT
      ...Array.from({ length: 20 }, (_, i) => {
        const p = 200 - i;
        return { open: p, high: p, low: p, close: p };
      }),
      // Index 20: enters SHORT at 180
      { open: 180, high: 180, low: 180, close: 180 },
      // Index 21: drops to TP (180 * 0.90 = 162)
      { open: 179, high: 179, low: 160, close: 165 },
    ]);

    const cfg = baseConfig({
      initialCapital: 1000,
      positionSizePct: 50,
      feePct: 0.1,
      longEnabled: false,
      shortEnabled: true,
      stopLossPct: 5,
      takeProfitPct: 10,
      shortRules: [
        {
          id: "short-r1",
          type: "RSI_LEVEL",
          period: 14,
          operator: "LT",
          threshold: 20,
        },
      ],
    });

    const result = runBacktest(candles, candles[20].time, cfg);
    expect(result.trades).toHaveLength(1);
    const t = result.trades[0];
    expect(t.side).toBe("SHORT");
    expect(t.exitReason).toBe("TP");
    expect(t.exitPrice).toBeCloseTo(162, 4);
    expect(t.feeUsd).toBeGreaterThan(0);
    expect(result.metrics.shortTrades).toBe(1);
    expect(result.metrics.totalFeesUsd).toBeCloseTo(t.feeUsd, 2);
    // Buy & Hold in a falling market (180 -> 165) must be negative
    expect(result.metrics.buyAndHoldReturnPct).toBeLessThan(0);
    // Strategy made money -> positive alpha
    expect(result.metrics.alphaVsBuyAndHoldPct).toBeGreaterThan(10);
  });
});
