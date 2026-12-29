import { describe, expect, it } from "vitest";
import { buildBinancePageRanges, normalizeBinanceKlines } from "@/lib/market/binance";
import { countWarmupAndInRange } from "@/lib/market";
import { aggregateCandlesTo4h, clampYahooWindow, normalizeCandles } from "@/lib/market/yahoo";
import { Candle } from "@/lib/types";

describe("Binance history helpers", () => {
  it("normalizes, deduplicates, filters invalid rows and sorts ascending", () => {
    const rows = [
      [1700003600000, "105", "110", "104", "108", "20", 1700007199999],
      [1700000000000, "100", "106", "99", "105", "15", 1700003599999],
      // Duplicate timestamp: should overwrite cleanly without duplicating entries
      [1700000000000, "100", "107", "99", "106", "18", 1700003599999],
      // Invalid zero price row: should be ignored
      [1700007200000, "0", "0", "0", "0", "0", 1700010799999],
    ] as Parameters<typeof normalizeBinanceKlines>[0];

    const candles = normalizeBinanceKlines(rows);
    expect(candles).toHaveLength(2);
    expect(candles[0].time).toBe(1700000000);
    expect(candles[0].close).toBe(106);
    expect(candles[0].high).toBe(107);
    expect(candles[1].time).toBe(1700003600);
  });

  it("paginates 1h range across multiple 1000-bar chunks and warns if > 2 years", () => {
    const endSec = 1767225600;
    const threeYearsSec = 3 * 365 * 86400;
    const { ranges, warning } = buildBinancePageRanges(endSec - threeYearsSec, endSec, "1h");

    expect(warning).toBeDefined();
    expect(ranges.length).toBeGreaterThan(10);
    expect(ranges[0].startMs).toBeLessThan(ranges[0].endMs);
    expect(ranges[ranges.length - 1].endMs).toBeLessThanOrEqual(endSec * 1000);
  });

  it("clamps 15m Binance download to max 30 pages (30,000 bars) with warning", () => {
    const endSec = 1767225600;
    const twoYearsSec = 730 * 86400;
    const { ranges, warning } = buildBinancePageRanges(endSec - twoYearsSec, endSec, "15m");

    expect(ranges).toHaveLength(30);
    expect(warning).toContain("15m");
  });
});

describe("Yahoo Finance helpers", () => {
  it("aggregates hourly candles accurately into 4h OHLCV buckets", () => {
    const hourly: Candle[] = [
      { time: 1700006400, open: 100, high: 105, low: 99, close: 102, volume: 10 }, // bucket 1700006400
      { time: 1700010000, open: 102, high: 108, low: 101, close: 104, volume: 25 },
      { time: 1700013600, open: 104, high: 106, low: 97, close: 98, volume: 15 },
      { time: 1700020800, open: 98, high: 112, low: 98, close: 110, volume: 40 }, // next 4h bucket
    ];

    const bars4h = aggregateCandlesTo4h(hourly);
    expect(bars4h).toHaveLength(2);
    expect(bars4h[0]).toEqual({
      time: 1700006400,
      open: 100,
      high: 108,
      low: 97,
      close: 98,
      volume: 50,
    });
    expect(bars4h[1]).toEqual({
      time: 1700020800,
      open: 98,
      high: 112,
      low: 98,
      close: 110,
      volume: 40,
    });
  });

  it("clamps 15m Yahoo requests older than 59 days and emits a warning", () => {
    const nowSec = 1767225600;
    const fromSec = nowSec - 180 * 86400; // 180 days ago
    const clamped = clampYahooWindow(fromSec, nowSec, "15m", 250, nowSec);

    expect(clamped.warning).toBeDefined();
    expect(clamped.warning).toContain("15m");
    expect(clamped.startSec).toBeGreaterThanOrEqual(nowSec - 59 * 86400);
  });

  it("deduplicates and counts warmup vs in-range bars correctly", () => {
    const normalized = normalizeCandles([
      { time: 300, open: 10, high: 12, low: 9, close: 11, volume: 5 },
      { time: 100, open: 8, high: 9, low: 7, close: 8.5, volume: 2 },
      { time: 200, open: 9, high: 10, low: 8, close: 9.5, volume: 3 },
      { time: 200, open: 9, high: 11, low: 8, close: 10, volume: 4 },
    ]);

    expect(normalized.map((c) => c.time)).toEqual([100, 200, 300]);
    expect(normalized[1].close).toBe(10);

    const counts = countWarmupAndInRange(normalized, 200);
    expect(counts).toEqual({ warmupCount: 1, inRangeCount: 2 });
  });
});
