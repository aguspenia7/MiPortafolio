import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { ensureDefaultWatchlist, seedMissingDefaults } from "@/lib/radar/watchlist";

export const dynamic = "force-dynamic";

const addItemSchema = z.object({
  action: z.literal("SEED_DEFAULTS").optional(),
  symbol: z
    .string()
    .trim()
    .min(1, "Ingresá un símbolo válido.")
    .max(20)
    .regex(/^[A-Za-z0-9.\-^=]+$/, "Caracteres inválidos en el símbolo.")
    .transform((v) => v.toUpperCase())
    .optional(),
  market: z.enum(["CRYPTO", "USA", "COMMODITIES"]).optional(),
});

const patchItemSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean(),
});

export async function GET() {
  try {
    await ensureDefaultWatchlist();
    const items = await prisma.radarWatchlistItem.findMany({
      orderBy: [{ market: "asc" }, { symbol: "asc" }],
    });
    return NextResponse.json({ items });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error cargando watchlist.";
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

  const parsed = addItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Activo inválido." },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.action === "SEED_DEFAULTS") {
      await seedMissingDefaults();
      const items = await prisma.radarWatchlistItem.findMany({
        orderBy: [{ market: "asc" }, { symbol: "asc" }],
      });
      return NextResponse.json({ items });
    }

    if (!parsed.data.symbol || !parsed.data.market) {
      return NextResponse.json(
        { error: "Ingresá símbolo y mercado." },
        { status: 400 },
      );
    }

    await ensureDefaultWatchlist();
    const item = await prisma.radarWatchlistItem.upsert({
      where: {
        symbol_market: { symbol: parsed.data.symbol, market: parsed.data.market },
      },
      update: { enabled: true },
      create: {
        symbol: parsed.data.symbol,
        market: parsed.data.market,
        enabled: true,
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error agregando activo.";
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

  const parsed = patchItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const item = await prisma.radarWatchlistItem.update({
      where: { id: parsed.data.id },
      data: { enabled: parsed.data.enabled },
    });
    return NextResponse.json({ item });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error actualizando activo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    await prisma.radarWatchlistItem.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error eliminando activo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
