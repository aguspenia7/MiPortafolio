import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  DEFAULT_ACCOUNT_ID,
  syncPaperPortfolio,
  updatePaperSettings,
} from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const patchSettingsSchema = z.object({
  accountId: z.string().trim().min(1).max(60).optional(),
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
  symbols: z.array(z.string().trim().min(1).max(20)).max(30).optional(),
});

async function checkPortfolioAccess(accountId: string) {
  const account = await prisma.paperAccount.findUnique({
    where: { id: accountId },
    select: { id: true, isPreset: true, userId: true },
  });
  if (!account || account.isPreset) return true;
  const user = await getCurrentUser();
  return Boolean(user && (user.isAdmin || account.userId === user.id));
}

export async function GET(req: NextRequest) {
  try {
    const accountId = req.nextUrl.searchParams.get("accountId")?.trim() || DEFAULT_ACCOUNT_ID;
    const allowed = await checkPortfolioAccess(accountId);
    if (!allowed) {
      return NextResponse.json({ error: "No tenés acceso a esta cartera." }, { status: 403 });
    }
    const syncParam = req.nextUrl.searchParams.get("sync");
    const forceParam = req.nextUrl.searchParams.get("force");
    const state = await syncPaperPortfolio({
      accountId,
      syncPrices: syncParam !== "0",
      forceSnapshot: forceParam === "1",
    });
    return NextResponse.json(state);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error sincronizando la cartera demo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Configuración inválida." },
      { status: 400 },
    );
  }

  const { accountId, ...patch } = parsed.data;
  const targetId = accountId || DEFAULT_ACCOUNT_ID;
  const allowed = await checkPortfolioAccess(targetId);
  if (!allowed) {
    return NextResponse.json({ error: "No tenés acceso a esta cartera." }, { status: 403 });
  }

  try {
    await updatePaperSettings(patch, targetId);
    const state = await syncPaperPortfolio({ accountId: targetId, syncPrices: false });
    return NextResponse.json(state);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error actualizando configuración.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
