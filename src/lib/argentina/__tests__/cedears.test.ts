import { describe, expect, it } from "vitest";
import {
  ArgentinaMacroData,
  computeArsPerformance,
  computeCedearPriceArs,
  computeCumulativeInflationPct,
  getCedearSpec,
  isPortfolioCedearFriendly,
} from "@/lib/argentina/cedears";
import { PRESET_PORTFOLIOS } from "@/lib/paper/presets";

describe("Argentina CEDEARs parity & inflation math", () => {
  it("computes theoretical BYMA CEDEAR ARS price from US price, CCL, and ratio", () => {
    expect(computeCedearPriceArs(200, 1750, 20)).toBeCloseTo(17500, 2); // AAPL 20:1
    expect(computeCedearPriceArs(600, 1750, 60)).toBeCloseTo(17500, 2); // SPY 60:1
    expect(computeCedearPriceArs(120, 1750, 24)).toBeCloseTo(8750, 2); // NVDA 24:1
    expect(computeCedearPriceArs(2400, 1750, 120)).toBeCloseTo(35000, 2); // MELI 120:1
  });

  it("maps special tickers and proxies cleanly, and returns null for non-CEDEAR bonds", () => {
    expect(getCedearSpec("BRK-B")).toEqual({ bymaTicker: "BRKB", ratio: 22 });
    expect(getCedearSpec("GOLD")?.bymaTicker).toBe("GLD");
    expect(getCedearSpec("GOLD")?.isProxy).toBe(true);
    expect(getCedearSpec("BTCUSDT")?.bymaTicker).toBe("IBIT");
    expect(getCedearSpec("SHY")).toBeNull();
  });

  it("compounds monthly INDEC inflation and computes ARS vs Inflation vs USD returns", () => {
    const inflationMonthly = [
      { date: "2026-01-31", pct: 2.0 },
      { date: "2026-02-28", pct: 2.5 },
      { date: "2026-03-31", pct: 1.5 },
    ];
    const cumInf = computeCumulativeInflationPct(
      inflationMonthly,
      "2026-01-01",
      "2026-03-31",
    );
    // (1.02 * 1.025 * 1.015 - 1) * 100 = 6.11825 -> 6.1
    expect(cumInf).toBeCloseTo(6.1, 1);

    const macro: ArgentinaMacroData = {
      live: { ccl: 1750, mep: 1665, oficial: 1655, blue: 1715, updatedAt: "2026-12-31T00:00:00Z" },
      annualMacro: {},
      cclHistory: [
        { date: "2026-01-01", sell: 1500 },
        { date: "2026-03-31", sell: 1650 }, // +10% CCL
      ],
      inflationMonthly,
      fallback: false,
    };

    const perf = computeArsPerformance({
      usdReturnPct: 10, // +10% USD * +10% CCL = +21% ARS
      fromDate: "2026-01-01",
      toDate: "2026-03-31",
      macro,
    });
    expect(perf.cclChangePct).toBeCloseTo(10, 1);
    expect(perf.arsReturnPct).toBeCloseTo(21, 1);
    expect(perf.inflationPct).toBeCloseTo(6.1, 1);
    // 1.21 / 1.06118 - 1 = +14.0% real sobre inflación
    expect(perf.realVsInflationPct).toBeCloseTo(14.0, 1);
  });

  it("ensures both new Argentina CEDEAR preset portfolios are 100% BYMA-operable", () => {
    const cons = PRESET_PORTFOLIOS.find((p) => p.id === "preset-cedears-conservador");
    const grow = PRESET_PORTFOLIOS.find((p) => p.id === "preset-cedears-crecimiento");
    expect(cons).toBeDefined();
    expect(grow).toBeDefined();
    expect(isPortfolioCedearFriendly(cons!.symbols)).toBe(true);
    expect(isPortfolioCedearFriendly(grow!.symbols)).toBe(true);
  });
});
