import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { getActiveBroker } from "@/lib/paper/broker";
import { signBybitV5Request } from "@/lib/paper/bybit";

describe("Bybit V5 broker adapter", () => {
  it("computes the exact Bybit V5 HMAC-SHA256 signature", () => {
    const timestamp = "1700000000000";
    const apiKey = "test-key";
    const apiSecret = "test-secret";
    const recvWindow = "5000";
    const payload = JSON.stringify({ category: "linear", symbol: "BTCUSDT" });

    const expected = crypto
      .createHmac("sha256", apiSecret)
      .update(`${timestamp}${apiKey}${recvWindow}${payload}`)
      .digest("hex");

    expect(
      signBybitV5Request({ timestamp, apiKey, apiSecret, recvWindow, payload }),
    ).toBe(expected);
  });

  it("falls back safely to PaperBroker when Bybit keys are missing", () => {
    const prevKey = process.env.BYBIT_API_KEY;
    const prevSecret = process.env.BYBIT_API_SECRET;
    delete process.env.BYBIT_API_KEY;
    delete process.env.BYBIT_API_SECRET;

    try {
      expect(getActiveBroker("PAPER").mode).toBe("PAPER");
      expect(getActiveBroker("BYBIT_TESTNET").mode).toBe("PAPER");
      expect(getActiveBroker("BYBIT_LIVE").mode).toBe("PAPER");
    } finally {
      if (prevKey !== undefined) process.env.BYBIT_API_KEY = prevKey;
      if (prevSecret !== undefined) process.env.BYBIT_API_SECRET = prevSecret;
    }
  });

  it("selects BybitBroker when Testnet keys are explicitly provided", () => {
    const prevKey = process.env.BYBIT_API_KEY;
    const prevSecret = process.env.BYBIT_API_SECRET;
    process.env.BYBIT_API_KEY = "demo-key";
    process.env.BYBIT_API_SECRET = "demo-secret";

    try {
      expect(getActiveBroker("BYBIT_TESTNET").mode).toBe("BYBIT_TESTNET");
    } finally {
      if (prevKey !== undefined) process.env.BYBIT_API_KEY = prevKey;
      else delete process.env.BYBIT_API_KEY;
      if (prevSecret !== undefined) process.env.BYBIT_API_SECRET = prevSecret;
      else delete process.env.BYBIT_API_SECRET;
    }
  });
});
