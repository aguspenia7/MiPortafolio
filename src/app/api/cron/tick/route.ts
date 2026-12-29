import { NextRequest, NextResponse } from "next/server";
import { syncPaperPortfolio } from "@/lib/paper/portfolio";
import { executeRadarScan } from "@/lib/radar/scanner";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
  }

  let shouldScan = false;
  try {
    const raw = await req.text();
    if (raw.trim()) {
      const json = JSON.parse(raw) as { scan?: boolean };
      shouldScan = Boolean(json.scan);
    }
  } catch {
    // default sync only
  }

  try {
    const portfolio = await syncPaperPortfolio({ syncPrices: true });
    let radar = null;
    if (shouldScan) {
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
      radar = {
        scannedPairs: scanRes.scannedPairs,
        activeSignals: scanRes.activeSignals.length,
        autoOpenedCount: scanRes.autoOpenedCount,
        elapsedMs: scanRes.elapsedMs,
      };
    }

    return NextResponse.json({
      ok: true,
      equityUsd: portfolio.summary.equityUsd,
      openPositions: portfolio.summary.openCount,
      radar,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error en cron tick.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
