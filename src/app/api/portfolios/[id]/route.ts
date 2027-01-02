import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  deleteCustomPortfolio,
  syncPaperPortfolio,
  updatePaperSettings,
} from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const patchSchema = z.object({
  autoFollowEnabled: z.boolean().optional(),
  allocationPct: z.coerce.number().min(1).max(100).optional(),
  maxOpenPositions: z.coerce.number().int().min(1).max(20).optional(),
  feePct: z.coerce.number().min(0).max(5).optional(),
  maxLeverage: z.coerce.number().int().min(1).max(10).optional(),
  autoLeverage: z.boolean().optional(),
  allowShorts: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(260).optional(),
  riskProfile: z.enum(["CONSERVADOR", "MODERADO", "AGRESIVO"]).optional(),
  investorStrategy: z
    .enum([
      "BALANCED_QUANT",
      "BUFFETT_VALUE",
      "MINERVINI_TREND",
      "DALIO_ALL_WEATHER",
      "ANTONACCI_MOMENTUM",
      "INCOME_BONDS",
    ])
    .optional(),
  minCashReservePct: z.coerce.number().min(0).max(80).optional(),
  monthlyContributionUsd: z.coerce.number().min(0).max(1_000_000).optional(),
  symbols: z.array(z.string().trim().min(1).max(20)).max(30).optional(),
});

async function assertCanAccessPortfolio(id: string) {
  const account = await prisma.paperAccount.findUnique({
    where: { id },
    select: { id: true, isPreset: true, userId: true },
  });
  if (!account) return { ok: false as const, status: 404, error: "La cartera no existe." };
  if (account.isPreset) return { ok: true as const };
  const user = await getCurrentUser();
  if (!user || (!user.isAdmin && account.userId !== user.id)) {
    return { ok: false as const, status: 403, error: "No tenés acceso a esta cartera." };
  }
  return { ok: true as const };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }
  const access = await assertCanAccessPortfolio(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  try {
    const syncParam = req.nextUrl.searchParams.get("sync");
    const forceParam = req.nextUrl.searchParams.get("force");
    const state = await syncPaperPortfolio({
      accountId: id,
      syncPrices: syncParam !== "0",
      forceSnapshot: forceParam === "1",
    });
    return NextResponse.json(state);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error cargando la cartera.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }
  const access = await assertCanAccessPortfolio(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Configuración inválida." },
      { status: 400 },
    );
  }

  try {
    await updatePaperSettings(parsed.data, id);
    const state = await syncPaperPortfolio({ accountId: id, syncPrices: false });
    return NextResponse.json(state);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error actualizando la cartera.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }
  const access = await assertCanAccessPortfolio(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    await deleteCustomPortfolio(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo eliminar la cartera.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
