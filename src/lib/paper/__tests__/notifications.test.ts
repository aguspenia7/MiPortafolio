import { describe, expect, it } from "vitest";
import {
  buildPortfolioNotifications,
  formatRelativeTimeEs,
  formatShareQty,
} from "@/lib/paper/notifications";

describe("Live portfolio notifications builder", () => {
  it("formats relative Spanish timestamps and share quantities cleanly", () => {
    const now = Date.UTC(2027, 0, 2, 12, 0, 0);
    expect(formatRelativeTimeEs(new Date(now - 25_000).toISOString(), now)).toBe("hace instantes");
    expect(formatRelativeTimeEs(new Date(now - 5 * 60_000).toISOString(), now)).toBe("hace 5 min");
    expect(formatRelativeTimeEs(new Date(now - 3 * 3600_000).toISOString(), now)).toBe("hace 3 h");
    expect(formatRelativeTimeEs(new Date(now - 2 * 86_400_000).toISOString(), now)).toBe("hace 2 días");

    expect(formatShareQty(14.5, "NVDA")).toBe("14.5 acc.");
    expect(formatShareQty(0.1234, "BTCUSDT")).toBe("0.1234 BTC");
    expect(formatShareQty(125.2, "SPY")).toBe("125 acc.");
  });

  it("builds BUY/SELL/ROTATE items with quantities, deduplicates matching decision logs, and sorts newest-first", () => {
    const tBuy = "2027-01-02T11:55:00.000Z";
    const tBuyDupLog = "2027-01-02T11:56:00.000Z";
    const tSell = "2027-01-02T11:59:00.000Z";
    const tHold = "2027-01-02T11:40:00.000Z";

    const list = buildPortfolioNotifications({
      accountId: "custom-1",
      accountName: "Mi Cartera IA",
      isPreset: false,
      openPositions: [
        {
          id: "pos-1",
          symbol: "NVDA",
          quantity: 12.5,
          entryPrice: 120,
          allocatedUsd: 1500,
          patternName: "Compra automática",
          openedAt: tBuy,
        },
      ],
      closedPositions: [
        {
          id: "pos-2",
          symbol: "AMD",
          quantity: 5,
          entryPrice: 150,
          exitPrice: 180,
          allocatedUsd: 750,
          realizedPnlUsd: 150,
          realizedPnlPct: 20,
          closeReason: "ROTATION",
          openedAt: "2027-01-01T10:00:00.000Z",
          closedAt: tSell,
        },
      ],
      decisions: [
        {
          id: "d-dup",
          action: "BUY",
          symbol: "NVDA",
          side: "LONG",
          reason: "Duplicate log within 180s",
          equityUsd: 10000,
          createdAt: tBuyDupLog,
        },
        {
          id: "d-hold",
          action: "HOLD",
          symbol: null,
          side: null,
          reason: "Sin nuevas oportunidades hoy.",
          equityUsd: 10150,
          createdAt: tHold,
        },
      ],
    });

    // Duplicate BUY log for NVDA must be skipped; remaining: AMD rotate, NVDA buy, HOLD, AMD original buy
    expect(list.length).toBe(4);
    expect(list[0].kind).toBe("ROTATE");
    expect(list[0].symbol).toBe("AMD");
    expect(list[0].pnlPct).toBe(20);
    expect(list[0].quantity).toBe(5);

    expect(list[1].kind).toBe("BUY");
    expect(list[1].symbol).toBe("NVDA");
    expect(list[1].title).toBe("Compra de NVIDIA");
    expect(list[1].quantity).toBe(12.5);
    expect(list[1].amountUsd).toBe(1500);

    expect(list[2].kind).toBe("HOLD");
    expect(list[3].kind).toBe("BUY");
    expect(list[3].symbol).toBe("AMD");
  });
});
