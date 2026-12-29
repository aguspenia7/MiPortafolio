import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { strategyConfigSchema } from "@/lib/backtest/types";
import { ensureSqliteWal, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const createStrategySchema = z.object({
  name: z.string().trim().min(1, "Ingresá un nombre para la estrategia.").max(80),
  description: z.string().trim().max(240).optional(),
  config: strategyConfigSchema,
});

export async function GET() {
  try {
    await ensureSqliteWal();
    const rows = await prisma.strategy.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { runs: true } },
      },
    });

    const strategies = rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      longLogic: row.longLogic as "AND" | "OR",
      longRules: JSON.parse(row.longRulesJson),
      shortEnabled: row.shortEnabled,
      shortLogic: row.shortLogic as "AND" | "OR",
      shortRules: JSON.parse(row.shortRulesJson),
      stopLossPct: row.stopLossPct,
      takeProfitPct: row.takeProfitPct,
      trailingStop: row.trailingStop,
      trailingPct: row.trailingPct ?? row.stopLossPct,
      positionSizePct: row.positionSizePct,
      feePct: row.feePct,
      runsCount: row._count.runs,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    return NextResponse.json({ strategies });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error leyendo estrategias.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createStrategySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de estrategia inválidos." },
      { status: 400 },
    );
  }

  try {
    await ensureSqliteWal();
    const { name, description, config } = parsed.data;
    const created = await prisma.strategy.create({
      data: {
        name,
        description: description || null,
        longLogic: config.longLogic,
        longRulesJson: JSON.stringify(config.longEnabled ? config.longRules : []),
        shortEnabled: config.shortEnabled,
        shortLogic: config.shortLogic,
        shortRulesJson: JSON.stringify(config.shortRules),
        stopLossPct: config.stopLossPct,
        takeProfitPct: config.takeProfitPct,
        trailingStop: config.trailingStop,
        trailingPct: config.trailingStop ? config.trailingPct : null,
        positionSizePct: config.positionSizePct,
        feePct: config.feePct,
      },
    });

    return NextResponse.json(
      {
        strategy: {
          id: created.id,
          name: created.name,
          description: created.description,
          longLogic: created.longLogic,
          longRules: JSON.parse(created.longRulesJson),
          shortEnabled: created.shortEnabled,
          shortLogic: created.shortLogic,
          shortRules: JSON.parse(created.shortRulesJson),
          stopLossPct: created.stopLossPct,
          takeProfitPct: created.takeProfitPct,
          trailingStop: created.trailingStop,
          trailingPct: created.trailingPct ?? created.stopLossPct,
          positionSizePct: created.positionSizePct,
          feePct: created.feePct,
          runsCount: 0,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error guardando estrategia.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
