import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { syncPaperPortfolio, updatePaperSettings } from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const patchSettingsSchema = z.object({
  autoFollowEnabled: z.boolean().optional(),
  allocationPct: z.coerce.number().min(1).max(100).optional(),
  maxOpenPositions: z.coerce.number().int().min(1).max(20).optional(),
  feePct: z.coerce.number().min(0).max(5).optional(),
  maxLeverage: z.coerce.number().int().min(2).max(10).optional(),
  autoLeverage: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const syncParam = req.nextUrl.searchParams.get("sync");
    const forceParam = req.nextUrl.searchParams.get("force");
    const state = await syncPaperPortfolio({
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

  try {
    await updatePaperSettings(parsed.data);
    const state = await syncPaperPortfolio({ syncPrices: false });
    return NextResponse.json(state);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error actualizando configuración.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
