import { NextRequest, NextResponse } from "next/server";
import { syncAllPortfolios } from "@/lib/paper/portfolio";
import { executeRadarScan } from "@/lib/radar/scanner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleTick(req: NextRequest, forceScanQuery?: boolean) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
  }

  let shouldScan = Boolean(forceScanQuery);
  if (req.method === "POST") {
    try {
      const raw = await req.text();
      if (raw.trim()) {
        const json = JSON.parse(raw) as { scan?: boolean };
        if (json.scan !== undefined) shouldScan = Boolean(json.scan);
      }
    } catch {
      // default sync only
    }
  }

  try {
    const leaderboard = await syncAllPortfolios({ syncPrices: true });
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

    const defaultPortfolio =
      leaderboard.portfolios.find((p) => p.id === "default") ?? leaderboard.portfolios[0];
    const leader = leaderboard.portfolios[0] ?? null;

    return NextResponse.json({
      ok: true,
      portfoliosCount: leaderboard.portfolios.length,
      leader: leader
        ? {
            id: leader.id,
            name: leader.name,
            totalReturnPct: leader.summary.totalReturnPct,
            equityUsd: leader.summary.equityUsd,
          }
        : null,
      equityUsd: defaultPortfolio?.summary.equityUsd ?? 10000,
      openPositions: defaultPortfolio?.summary.openCount ?? 0,
      radar,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error en cron tick.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const scanFlag = req.nextUrl.searchParams.get("scan") === "1";
  return handleTick(req, scanFlag);
}

export async function POST(req: NextRequest) {
  return handleTick(req, false);
}
