import { describe, expect, it } from "vitest";
import { isRegularMarketOpen } from "@/lib/market/hours";

describe("US regular market hours guard (NYSE/NASDAQ 09:30–16:00 ET)", () => {
  it("handles winter EST weekday sessions (no pre-market or after-hours)", () => {
    // 2027-01-05 is Tuesday (EST = UTC-5)
    expect(isRegularMarketOpen("USA", new Date("2027-01-05T14:29:00Z"))).toMatchObject({
      isOpen: false,
      session: "PRE_MARKET",
    });
    expect(isRegularMarketOpen("USA", new Date("2027-01-05T14:30:00Z"))).toMatchObject({
      isOpen: true,
      session: "OPEN",
    });
    expect(isRegularMarketOpen("USA", new Date("2027-01-05T20:59:00Z"))).toMatchObject({
      isOpen: true,
      session: "OPEN",
    });
    expect(isRegularMarketOpen("USA", new Date("2027-01-05T21:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "AFTER_HOURS",
    });
  });

  it("handles summer EDT weekday sessions accurately", () => {
    // 2027-07-14 is Wednesday (EDT = UTC-4)
    expect(isRegularMarketOpen("USA", new Date("2027-07-14T13:29:00Z"))).toMatchObject({
      isOpen: false,
      session: "PRE_MARKET",
    });
    expect(isRegularMarketOpen("USA", new Date("2027-07-14T13:30:00Z"))).toMatchObject({
      isOpen: true,
      session: "OPEN",
    });
    expect(isRegularMarketOpen("USA", new Date("2027-07-14T19:59:00Z"))).toMatchObject({
      isOpen: true,
      session: "OPEN",
    });
    expect(isRegularMarketOpen("USA", new Date("2027-07-14T20:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "AFTER_HOURS",
    });
  });

  it("blocks weekends and NYSE holidays including observed Friday closures", () => {
    expect(isRegularMarketOpen("USA", new Date("2027-01-02T16:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "WEEKEND",
    });
    // New Year's Day 2027 (Fri)
    expect(isRegularMarketOpen("USA", new Date("2027-01-01T16:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "HOLIDAY",
    });
    // Good Friday 2027 (Mar 26)
    expect(isRegularMarketOpen("USA", new Date("2027-03-26T16:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "HOLIDAY",
    });
    // Independence Day 2027 is Sun Jul 4 -> observed Mon Jul 5
    expect(isRegularMarketOpen("USA", new Date("2027-07-05T16:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "HOLIDAY",
    });
    // Thanksgiving 2027 (4th Thu Nov = Nov 25)
    expect(isRegularMarketOpen("USA", new Date("2027-11-25T16:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "HOLIDAY",
    });
    // Christmas 2027 is Sat Dec 25 -> observed Fri Dec 24
    expect(isRegularMarketOpen("USA", new Date("2027-12-24T16:00:00Z"))).toMatchObject({
      isOpen: false,
      session: "HOLIDAY",
    });
  });

  it("keeps crypto open 24/7 even on weekends and US holidays", () => {
    expect(isRegularMarketOpen("CRYPTO", new Date("2027-01-02T16:00:00Z"))).toMatchObject({
      isOpen: true,
      session: "CRYPTO_24_7",
    });
  });
});
