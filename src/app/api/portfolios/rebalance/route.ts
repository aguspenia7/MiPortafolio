import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { runInstitutionalLiveEngine } from "@/lib/paper/autonomous";
import { syncAllPortfolios } from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  try {
    const user = await getCurrentUser();
    const engineRes = await runInstitutionalLiveEngine();
    const leaderboard = await syncAllPortfolios({
      syncPrices: false,
      filterByOwner: true,
      ownerUserId: user?.id ?? null,
      includeUnownedCustom: Boolean(user?.isAdmin),
    });

    return NextResponse.json({
      leaderboard,
      elapsedMs: engineRes.elapsedMs,
      autoOpenedCount: engineRes.totalOpened,
      autoOpenedSymbols: engineRes.openedSymbols,
      scannedPairs: engineRes.scannedSymbols,
      activeSignalsCount: engineRes.totalOpened + engineRes.totalClosed,
      marketStatus: {
        usaOpen: engineRes.usaMarketOpen,
        usaSessionLabel: engineRes.usaSessionLabel,
        deferredCount: engineRes.deferredCount,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error ejecutando la evaluación institucional.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
