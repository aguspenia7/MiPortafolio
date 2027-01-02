import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PRICING } from "@/lib/auth/plans";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  createCustomPortfolio,
  hydratePortfolioYtdFromSimulation,
  saveSimulatedAnnualResults,
  syncAllPortfolios,
  syncPaperPortfolio,
} from "@/lib/paper/portfolio";
import {
  InvestorStrategyId,
  LIVE_START_YEAR,
  PortfolioCategory,
  RiskProfile,
} from "@/lib/paper/presets";
import {
  PortfolioStudyAndSimulationResult,
  runPortfolioStudyAndSimulation,
} from "@/lib/portfolio/analyze-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const createPortfolioSchema = z.object({
  name: z.string().trim().min(2, "Ingresá un nombre para la cartera.").max(80),
  description: z.string().trim().max(260).optional(),
  category: z
    .enum([
      "MULTI",
      "TECH",
      "AI",
      "SP500_BONDS",
      "BONDS",
      "DIVIDENDS",
      "PHARMA",
      "GOLD",
      "CRYPTO",
      "COMMODITIES",
      "CEDEARS",
      "ARGENTINA",
      "CUSTOM",
    ])
    .default("CUSTOM"),
  riskProfile: z.enum(["CONSERVADOR", "MODERADO", "AGRESIVO"]).default("MODERADO"),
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
  minCashReservePct: z.coerce.number().min(0).max(80).default(25),
  symbols: z
    .array(z.string().trim().min(1).max(20))
    .min(1, "Seleccioná al menos 1 activo.")
    .max(25, "Máximo 25 activos por cartera."),
  initialBalance: z.coerce.number().min(100).max(10_000_000).default(10000),
  monthlyContributionUsd: z.coerce.number().min(0).max(100_000).default(0),
  maxLeverage: z.coerce.number().int().min(1).max(10).optional(),
  allowShorts: z.boolean().optional(),
  allocationPct: z.coerce.number().min(5).max(50).optional(),
  maxOpenPositions: z.coerce.number().int().min(1).max(15).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const syncParam = req.nextUrl.searchParams.get("sync");
    const leaderboard = await syncAllPortfolios({
      syncPrices: syncParam !== "0",
      filterByOwner: true,
      ownerUserId: user?.id ?? null,
      includeUnownedCustom: Boolean(user?.isAdmin),
    });
    return NextResponse.json(leaderboard);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error cargando las carteras.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      {
        error: "Iniciá sesión gratis para crear y guardar tu propia cartera.",
        code: "AUTH_REQUIRED",
      },
      { status: 401 },
    );
  }

  if (!user.isPro) {
    const existingCount = await prisma.paperAccount.count({
      where: { isPreset: false, userId: user.id },
    });
    if (existingCount >= PRICING.freeMaxCustomPortfolios) {
      return NextResponse.json(
        {
          error:
            "El plan Gratis permite hasta 1 cartera personalizada. Pasate a Pro para crear carteras ilimitadas.",
          code: "PRO_REQUIRED",
        },
        { status: 403 },
      );
    }
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createPortfolioSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de cartera inválidos." },
      { status: 400 },
    );
  }

  try {
    const created = await createCustomPortfolio({
      userId: user.id,
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category as PortfolioCategory,
      riskProfile: parsed.data.riskProfile as RiskProfile,
      investorStrategy: parsed.data.investorStrategy as InvestorStrategyId,
      minCashReservePct: parsed.data.minCashReservePct,
      symbols: parsed.data.symbols,
      initialBalance: parsed.data.initialBalance,
      monthlyContributionUsd: parsed.data.monthlyContributionUsd,
      maxLeverage: parsed.data.maxLeverage ?? 1,
      allowShorts: parsed.data.allowShorts ?? false,
      allocationPct: parsed.data.allocationPct,
      maxOpenPositions: parsed.data.maxOpenPositions,
    });

    // Evaluate full 3-year institutional study (2026 YTD, 2025, 2024) on creation
    const currentYear = new Date().getUTCFullYear();
    let didHydrateYtd = false;
    let studyResult: PortfolioStudyAndSimulationResult | null = null;
    let summaryText =
      currentYear >= LIVE_START_YEAR
        ? `Ciclo ${currentYear} iniciado con $${created.initialBalance.toLocaleString("en-US")} — evaluando oportunidades institucionales.`
        : `100% en liquidez — pendiente de simular ${currentYear} desde el 01/01.`;

    try {
      const study = await runPortfolioStudyAndSimulation({
        symbols: parsed.data.symbols.slice(0, 15),
        investorStrategy: parsed.data.investorStrategy as InvestorStrategyId,
        riskProfile: parsed.data.riskProfile as RiskProfile,
        initialCapital: created.initialBalance,
        monthlyContributionUsd: parsed.data.monthlyContributionUsd,
        minCashReservePct: created.minCashReservePct,
        allocationPct: created.allocationPct,
        maxOpenPositions: created.maxOpenPositions,
        years: 2,
      });
      studyResult = study;

      if (study.annualBacktests.length > 0) {
        await saveSimulatedAnnualResults(created.id, study.annualBacktests);
      }

      if (currentYear < LIVE_START_YEAR) {
        const ytdReport = study.annualBacktests.find((r) => r.year === currentYear);
        if (ytdReport) {
          didHydrateYtd = await hydratePortfolioYtdFromSimulation(created.id, ytdReport, {
            force: true,
          });
        }
      } else {
        const nextWaiting = study.opportunities.find(
          (o) => o.status === "NEAR_ZONE" || o.status === "WAITING_PULLBACK" || o.status === "BUY_NOW",
        );
        if (nextWaiting) {
          summaryText = `Ciclo ${currentYear} iniciado con $${created.initialBalance.toLocaleString("en-US")} · Próximo seguimiento: ${nextWaiting.symbol}.`;
        }
      }
    } catch {
      // Keep clean initial cash safely if external quotes fail during creation
    }

    if (!didHydrateYtd) {
      await prisma.paperAccount.update({
        where: { id: created.id },
        data: {
          lastDecisionAt: new Date(),
          lastDecisionSummary: summaryText,
        },
      });
    }

    const portfolio = await syncPaperPortfolio({ accountId: created.id, syncPrices: false });
    const leaderboard = await syncAllPortfolios({
      syncPrices: false,
      filterByOwner: true,
      ownerUserId: user.id,
      includeUnownedCustom: user.isAdmin,
    });

    return NextResponse.json({ portfolio, leaderboard, study: studyResult }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo crear la cartera.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
