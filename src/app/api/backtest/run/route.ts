import { NextRequest, NextResponse } from "next/server";
import { runBacktest } from "@/lib/backtest/engine";
import { getRequiredWarmupBars, strategyConfigSchema } from "@/lib/backtest/types";
import { fetchHistoricalCandles } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "El cuerpo JSON de la solicitud no es válido." },
      { status: 400 },
    );
  }

  const parsed = strategyConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Configuración de estrategia inválida.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const config = parsed.data;
  if (config.fromDate >= config.toDate) {
    return NextResponse.json(
      { error: "La fecha 'Desde' debe ser anterior a la fecha 'Hasta'." },
      { status: 400 },
    );
  }

  const hasLongRules = config.longEnabled && config.longRules.length > 0;
  const hasShortRules = config.shortEnabled && config.shortRules.length > 0;
  if (!hasLongRules && !hasShortRules) {
    return NextResponse.json(
      {
        error:
          "Agregá al menos una regla de entrada en Long o en Short antes de ejecutar el backtest.",
      },
      { status: 400 },
    );
  }

  try {
    const warmupBars = getRequiredWarmupBars(config);
    const history = await fetchHistoricalCandles({
      symbol: config.symbol,
      market: config.market,
      timeframe: config.timeframe,
      fromDate: config.fromDate,
      toDate: config.toDate,
      warmupBars,
    });

    const result = runBacktest(history.candles, history.visibleFromTime, config, {
      source: history.source,
      warning: history.warning,
    });

    return NextResponse.json({
      result,
      candles: history.candles,
      visibleFromTime: history.visibleFromTime,
      warmupCount: history.warmupCount,
      inRangeCount: history.inRangeCount,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error inesperado ejecutando el backtest.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
