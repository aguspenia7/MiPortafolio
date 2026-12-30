import { NextResponse } from "next/server";
import { syncAllPortfolios } from "@/lib/paper/portfolio";
import { executeRadarScan } from "@/lib/radar/scanner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  try {
    const scanRes = await executeRadarScan({
      marketFilter: "ALL",
      timeframes: ["4h"],
      lookbackDays: 730,
      minWinRatePct: 55,
      minTrades: 6,
      minProfitFactor: 1.1,
      maxSignalAgeBars: 2,
      sideFilter: "ALL",
    });
    const leaderboard = await syncAllPortfolios({ syncPrices: false });

    return NextResponse.json({
      leaderboard,
      elapsedMs: scanRes.elapsedMs,
      autoOpenedCount: scanRes.autoOpenedCount,
      autoOpenedSymbols: scanRes.autoOpenedSymbols,
      scannedPairs: scanRes.scannedPairs,
      activeSignalsCount: scanRes.activeSignals.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error ejecutando la evaluación 24/7.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
