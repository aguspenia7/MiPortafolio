import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InvestorStrategyId, RiskProfile } from "@/lib/paper/presets";
import { runPortfolioStudyAndSimulation } from "@/lib/portfolio/analyze-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const simulateSchema = z.object({
  symbols: z
    .array(z.string().trim().min(1).max(20))
    .min(1, "Agregá al menos 1 activo para simular.")
    .max(15, "Máximo 15 activos por simulación."),
  investorStrategy: z
    .enum([
      "BALANCED_QUANT",
      "BUFFETT_VALUE",
      "MINERVINI_TREND",
      "DALIO_ALL_WEATHER",
      "ANTONACCI_MOMENTUM",
      "INCOME_BONDS",
    ])
    .default("BALANCED_QUANT"),
  riskProfile: z.enum(["CONSERVADOR", "MODERADO", "AGRESIVO"]).default("MODERADO"),
  initialCapital: z.coerce.number().min(100).max(10_000_000).default(10000),
  monthlyContributionUsd: z.coerce.number().min(0).max(100_000).default(0),
  minCashReservePct: z.coerce.number().min(0).max(80).default(25),
  allocationPct: z.coerce.number().min(5).max(50).default(16),
  maxOpenPositions: z.coerce.number().int().min(1).max(15).default(5),
  feePct: z.coerce.number().min(0).max(2).default(0.1),
  years: z.coerce.number().int().min(1).max(3).default(2),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = simulateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parámetros de simulación inválidos." },
      { status: 400 },
    );
  }

  try {
    const years: 1 | 2 | 3 =
      parsed.data.years === 1 ? 1 : parsed.data.years === 3 ? 3 : 2;
    const study = await runPortfolioStudyAndSimulation({
      symbols: parsed.data.symbols,
      investorStrategy: parsed.data.investorStrategy as InvestorStrategyId,
      riskProfile: parsed.data.riskProfile as RiskProfile,
      initialCapital: parsed.data.initialCapital,
      monthlyContributionUsd: parsed.data.monthlyContributionUsd,
      minCashReservePct: parsed.data.minCashReservePct,
      allocationPct: parsed.data.allocationPct,
      maxOpenPositions: parsed.data.maxOpenPositions,
      feePct: parsed.data.feePct,
      years,
    });

    return NextResponse.json(study);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo completar la simulación.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
