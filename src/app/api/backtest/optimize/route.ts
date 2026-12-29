import { NextRequest, NextResponse } from "next/server";
import {
  getOptimizerWarmupBars,
  optimizeRequestSchema,
  runGridOptimization,
} from "@/lib/backtest/optimizer";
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

  const parsed = optimizeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Parámetros de optimización inválidos.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const reqData = parsed.data;
  if (reqData.config.fromDate >= reqData.config.toDate) {
    return NextResponse.json(
      { error: "La fecha 'Desde' debe ser anterior a la fecha 'Hasta'." },
      { status: 400 },
    );
  }

  const hasLong = reqData.config.longEnabled && reqData.config.longRules.length > 0;
  const hasShort = reqData.config.shortEnabled && reqData.config.shortRules.length > 0;
  if (!hasLong && !hasShort) {
    return NextResponse.json(
      { error: "Configurá al menos una regla de entrada antes de optimizar." },
      { status: 400 },
    );
  }

  try {
    const warmupBars = getOptimizerWarmupBars(reqData);
    const history = await fetchHistoricalCandles({
      symbol: reqData.config.symbol,
      market: reqData.config.market,
      timeframe: reqData.config.timeframe,
      fromDate: reqData.config.fromDate,
      toDate: reqData.config.toDate,
      warmupBars,
    });

    const response = runGridOptimization(
      history.candles,
      history.visibleFromTime,
      reqData,
      { source: history.source, warning: history.warning },
    );

    return NextResponse.json(response);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error ejecutando el optimizador de parámetros.";
    const status = message.includes("Cruce / Media Móvil") ? 400 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
