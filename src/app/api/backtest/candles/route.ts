import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchHistoricalCandles } from "@/lib/market";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1, "El símbolo es obligatorio.")
    .max(20, "El símbolo es demasiado largo.")
    .regex(/^[A-Za-z0-9.\-^=]+$/, "El símbolo contiene caracteres inválidos."),
  market: z.enum(["CRYPTO", "USA", "COMMODITIES"]).default("CRYPTO"),
  timeframe: z.enum(["15m", "1h", "4h", "1d"]).default("4h"),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha 'from' inválido (YYYY-MM-DD)."),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha 'to' inválido (YYYY-MM-DD)."),
  warmup: z.coerce.number().int().min(0).max(500).optional().default(250),
});

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    symbol: sp.get("symbol") ?? "",
    market: sp.get("market") ?? "CRYPTO",
    timeframe: sp.get("timeframe") ?? "4h",
    from: sp.get("from") ?? "",
    to: sp.get("to") ?? "",
    warmup: sp.get("warmup") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Parámetros inválidos.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { symbol, market, timeframe, from, to, warmup } = parsed.data;
  if (from >= to) {
    return NextResponse.json(
      { error: "La fecha 'Desde' debe ser anterior a la fecha 'Hasta'." },
      { status: 400 },
    );
  }

  try {
    const payload = await fetchHistoricalCandles({
      symbol,
      market,
      timeframe,
      fromDate: from,
      toDate: to,
      warmupBars: warmup,
    });
    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error inesperado descargando velas históricas.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
