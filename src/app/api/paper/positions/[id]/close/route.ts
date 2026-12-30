import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  closePaperPosition,
  partialClosePaperPosition,
  syncPaperPortfolio,
} from "@/lib/paper/portfolio";
import { fetchLivePrices } from "@/lib/paper/prices";
import { MarketType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }

  let sellPct = 100;
  try {
    const raw = await req.text();
    if (raw.trim()) {
      const parsed = JSON.parse(raw) as { sellPct?: number };
      if (typeof parsed.sellPct === "number" && Number.isFinite(parsed.sellPct)) {
        sellPct = Math.max(10, Math.min(100, parsed.sellPct));
      }
    }
  } catch {
    // default full close (100%)
  }

  try {
    const pos = await prisma.paperPosition.findUnique({ where: { id } });
    if (!pos || pos.status !== "OPEN") {
      return NextResponse.json(
        { error: "Posición no encontrada o ya cerrada." },
        { status: 404 },
      );
    }

    const liveMap = await fetchLivePrices([
      { symbol: pos.symbol, market: pos.market as MarketType },
    ]);
    const exitPrice = liveMap[pos.symbol.toUpperCase()] ?? pos.currentPrice;

    const closed =
      sellPct < 99.5
        ? await partialClosePaperPosition(pos.id, exitPrice, sellPct, "MANUAL")
        : await closePaperPosition(pos.id, exitPrice, "MANUAL");

    const portfolio = await syncPaperPortfolio({ accountId: pos.accountId, syncPrices: false });

    return NextResponse.json({ position: closed, portfolio, sellPct });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error cerrando la posición demo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
