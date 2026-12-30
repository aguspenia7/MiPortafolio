import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { closePaperPosition, syncPaperPortfolio } from "@/lib/paper/portfolio";
import { fetchLivePrices } from "@/lib/paper/prices";
import { MarketType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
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

    const closed = await closePaperPosition(pos.id, exitPrice, "MANUAL");
    const portfolio = await syncPaperPortfolio({ accountId: pos.accountId, syncPrices: false });

    return NextResponse.json({ position: closed, portfolio });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error cerrando la posición demo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
