import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchHistoricalCandles } from "@/lib/market";
import { auditPatternBacktest } from "@/lib/radar/evaluator";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const auditSchema = z.object({
  symbol: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()),
  market: z.enum(["CRYPTO", "USA", "COMMODITIES"]),
  timeframe: z.enum(["15m", "1h", "4h", "1d"]),
  patternId: z.string().min(1),
  lookbackDays: z.coerce.number().int().min(180).max(730).default(730),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = auditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parámetros inválidos." },
      { status: 400 },
    );
  }

  const { symbol, market, timeframe, patternId, lookbackDays } = parsed.data;
  const now = new Date();
  const toDate = now.toISOString().slice(0, 10);
  const fromObj = new Date(now);
  fromObj.setUTCDate(fromObj.getUTCDate() - lookbackDays);
  const fromDate = fromObj.toISOString().slice(0, 10);

  try {
    const history = await fetchHistoricalCandles({
      symbol,
      market,
      timeframe,
      fromDate,
      toDate,
      warmupBars: 220,
    });

    const result = auditPatternBacktest(
      history.candles,
      history.visibleFromTime,
      {
        symbol,
        market,
        timeframe,
        fromDate: history.fromDate,
        toDate: history.toDate,
        source: history.source,
        warning: history.warning,
      },
      patternId,
    );

    return NextResponse.json({
      result,
      candles: history.candles,
      visibleFromTime: history.visibleFromTime,
      warmupCount: history.warmupCount,
      inRangeCount: history.inRangeCount,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error auditando patrón.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
