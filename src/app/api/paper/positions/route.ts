import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  DEFAULT_ACCOUNT_ID,
  openPaperPosition,
  syncPaperPortfolio,
} from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";

const openPositionSchema = z.object({
  accountId: z.string().trim().min(1).max(60).optional(),
  signalKey: z.string().optional(),
  symbol: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()),
  market: z.enum(["CRYPTO", "USA", "COMMODITIES"]),
  timeframe: z.enum(["15m", "1h", "4h", "1d"]),
  patternId: z.string().min(1),
  patternName: z.string().min(1),
  side: z.enum(["LONG", "SHORT"]),
  entryPrice: z.coerce.number().positive(),
  stopLoss: z.coerce.number().min(0).default(0),
  takeProfit: z.coerce.number().min(0).default(0),
  leverage: z.coerce.number().int().min(1).max(10).default(1),
  signalScore: z.coerce.number().int().min(0).max(100).optional(),
  priceVenue: z.string().optional(),
  sourceWinRatePct: z.coerce.number().min(0).max(100).optional(),
  sourceWilsonPct: z.coerce.number().min(0).max(100).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = openPositionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parámetros de operación inválidos." },
      { status: 400 },
    );
  }

  const { accountId, ...payload } = parsed.data;
  const targetId = accountId || DEFAULT_ACCOUNT_ID;

  try {
    const position = await openPaperPosition(payload, targetId);
    const portfolio = await syncPaperPortfolio({ accountId: targetId, syncPrices: false });
    return NextResponse.json({ position, portfolio }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo abrir la posición demo.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
