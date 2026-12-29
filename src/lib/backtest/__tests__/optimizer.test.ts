import { describe, expect, it } from "vitest";
import {
  downsampleEquityCurve,
  runGridOptimization,
} from "@/lib/backtest/optimizer";
import { EquityPoint, StrategyConfig } from "@/lib/backtest/types";
import { Candle } from "@/lib/types";

function makeCandles(
  rows: Array<{ open: number; high: number; low: number; close: number }>,
  startSec = 1_700_000_000,
): Candle[] {
  return rows.map((r, i) => ({
    time: startSec + i * 3600,
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: 100,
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
    longRules: [
      {
        id: "rsi-1",
        type: "RSI_LEVEL",
        period: 14,
        operator: "GT",
        threshold: 70,
      },
    ],
    shortEnabled: false,
    shortLogic: "AND",
    shortRules: [],
    stopLossPct: 2,
    takeProfitPct: 5,
    trailingStop: false,
    trailingPct: 2,
    ...overrides,
  };
}

describe("downsampleEquityCurve", () => {
  it("preserves start, end, and extrema within maxPoints", () => {
    const pts: EquityPoint[] = Array.from({ length: 1000 }, (_, i) => ({
      time: i * 60,
      equity: i === 250 ? 2500 : i === 750 ? 400 : 1000 + Math.sin(i / 10) * 50,
      buyAndHold: 1000 + i,
      drawdownPct: 0,
    }));

    const compact = downsampleEquityCurve(pts, 100);
    expect(compact.length).toBeLessThanOrEqual(100);
    expect(compact[0]).toEqual(pts[0]);
    expect(compact[compact.length - 1]).toEqual(pts[pts.length - 1]);
    expect(compact.some((p) => p.equity === 2500)).toBe(true);
    expect(compact.some((p) => p.equity === 400)).toBe(true);
  });
});

describe("runGridOptimization", () => {
  it("ranks RISK_GRID combinations by netReturnPct descending", () => {
    const candles = makeCandles([
      ...Array.from({ length: 20 }, (_, i) => {
        const p = 100 + i;
        return { open: p, high: p, low: p, close: p };
      }),
      // Index 20: enters LONG at 120
      { open: 120, high: 120, low: 120, close: 120 },
      // Index 21: rallies to 132 (+10%) with shallow dip to 118.5 (-1.25%)
      { open: 120, high: 132, low: 118.5, close: 130 },
    ]);

    const res = runGridOptimization(candles, candles[20].time, {
      config: baseConfig(),
      mode: "RISK_GRID",
      stopLossValues: [1, 3],
      takeProfitValues: [4, 9],
    });

    expect(res.testedCombinations).toBe(4);
    expect(res.results[0].params.stopLossPct).toBe(3);
    expect(res.results[0].params.takeProfitPct).toBe(9);
    expect(res.results[0].metrics.netReturnPct).toBeGreaterThanOrEqual(
      res.results[res.results.length - 1].metrics.netReturnPct,
    );
  });

  it("throws descriptive error on MA_GRID without MA_CROSS rules", () => {
    const candles = makeCandles(
      Array.from({ length: 30 }, (_, i) => ({
        open: 100 + i,
        high: 101 + i,
        low: 99 + i,
        close: 100 + i,
      })),
    );

    expect(() =>
      runGridOptimization(candles, candles[15].time, {
        config: baseConfig(),
        mode: "MA_GRID",
        fastPeriods: [5, 10],
        slowPeriods: [20],
      }),
    ).toThrow(/Cruce \/ Media Móvil/);
  });

  it("skips invalid fast >= slow pairs on MA_GRID", () => {
    const candles = makeCandles(
      Array.from({ length: 40 }, (_, i) => ({
        open: 100 + i,
        high: 101 + i,
        low: 99 + i,
        close: 100 + i,
      })),
    );

    const cfg = baseConfig({
      longRules: [
        {
          id: "ma-1",
          type: "MA_CROSS",
          fastType: "EMA",
          fastPeriod: 5,
          slowType: "EMA",
          slowPeriod: 20,
          condition: "CROSS_ABOVE",
        },
      ],
    });

    const res = runGridOptimization(candles, candles[15].time, {
      config: cfg,
      mode: "MA_GRID",
      fastPeriods: [10, 20],
      slowPeriods: [15, 20, 30],
    });

    // Valid pairs where fast < slow: (10,15), (10,20), (10,30), (20,30) = 4
    expect(res.testedCombinations).toBe(4);
    expect(
      res.results.every((r) => r.params.fastPeriod < r.params.slowPeriod),
    ).toBe(true);
  });
});
