import { describe, expect, it } from "vitest";
import {
  checkStopTakeProfitHit,
  computeLiquidationPrice,
  computePositionValuation,
} from "@/lib/paper/portfolio";

describe("Paper leveraged futures valuation math", () => {
  it("computes leveraged LONG ROE% on margin net of fees", () => {
    // Margin = $1,000, Leverage = x5 -> Notional = $5,000 -> Qty = 50 @ $100
    const val = computePositionValuation({
      side: "LONG",
      entryPrice: 100,
      markPrice: 104, // +4% underlying move -> +20% gross ROE at x5
      quantity: 50,
      allocatedUsd: 1000,
      entryFeeUsd: 5, // 0.1% of 5000
      feePct: 0.1, // exit fee = 0.1% of 5200 = 5.20
    });

    // gross = +200, fees = 10.20 -> net = +189.80 (+18.98% ROE)
    expect(val.unrealizedPnlUsd).toBeCloseTo(189.8, 2);
    expect(val.unrealizedPnlPct).toBeCloseTo(18.98, 2);
  });

  it("caps isolated margin loss at -100% ROE", () => {
    const val = computePositionValuation({
      side: "LONG",
      entryPrice: 100,
      markPrice: 80, // -20% move at x10 would be -200% un-capped
      quantity: 100,
      allocatedUsd: 1000,
      entryFeeUsd: 10,
      feePct: 0.1,
    });

    expect(val.unrealizedPnlUsd).toBe(-1000);
    expect(val.unrealizedPnlPct).toBe(-100);
    expect(val.markValueUsd).toBe(0);
  });

  it("computes isolated liquidation prices and detects LIQUIDATED before SL", () => {
    const longLiq = computeLiquidationPrice("LONG", 100, 10);
    expect(longLiq).toBeCloseTo(91, 2);

    const shortLiq = computeLiquidationPrice("SHORT", 100, 5);
    expect(shortLiq).toBeCloseTo(118, 2);

    expect(
      checkStopTakeProfitHit({
        side: "LONG",
        markPrice: 90,
        stopLoss: 92,
        takeProfit: 110,
        liquidationPrice: longLiq,
      }),
    ).toEqual({ hit: "LIQUIDATED", fillPrice: longLiq });

    expect(
      checkStopTakeProfitHit({
        side: "SHORT",
        markPrice: 119,
        stopLoss: 115,
        takeProfit: 90,
        liquidationPrice: shortLiq,
      }),
    ).toEqual({ hit: "LIQUIDATED", fillPrice: shortLiq });
  });
});
