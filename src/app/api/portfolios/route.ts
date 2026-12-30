import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchHistoricalCandles } from "@/lib/market";
import { fetchHyperliquidXyzPrices } from "@/lib/market/perps";
import {
  AssetRegimeSnapshot,
  computeAssetRegime,
  runAutonomousPortfoliosEngine,
} from "@/lib/paper/autonomous";
import {
  createCustomPortfolio,
  syncAllPortfolios,
  syncPaperPortfolio,
} from "@/lib/paper/portfolio";
import { PortfolioCategory, RiskProfile, inferSymbolMarket } from "@/lib/paper/presets";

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
      "GOLD",
      "CRYPTO",
      "COMMODITIES",
      "CUSTOM",
    ])
    .default("CUSTOM"),
  riskProfile: z.enum(["CONSERVADOR", "MODERADO", "AGRESIVO"]).default("MODERADO"),
  symbols: z
    .array(z.string().trim().min(1).max(20))
    .min(1, "Seleccioná al menos 1 activo.")
    .max(25, "Máximo 25 activos por cartera."),
  initialBalance: z.coerce.number().min(100).max(10_000_000).default(10000),
  maxLeverage: z.coerce.number().int().min(1).max(10).optional(),
  allowShorts: z.boolean().optional(),
  allocationPct: z.coerce.number().min(5).max(100).optional(),
  maxOpenPositions: z.coerce.number().int().min(1).max(15).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const syncParam = req.nextUrl.searchParams.get("sync");
    const leaderboard = await syncAllPortfolios({ syncPrices: syncParam !== "0" });
    return NextResponse.json(leaderboard);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error cargando las carteras autónomas.";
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

  const parsed = createPortfolioSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de cartera inválidos." },
      { status: 400 },
    );
  }

  try {
    const created = await createCustomPortfolio({
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category as PortfolioCategory,
      riskProfile: parsed.data.riskProfile as RiskProfile,
      symbols: parsed.data.symbols,
      initialBalance: parsed.data.initialBalance,
      maxLeverage: parsed.data.maxLeverage,
      allowShorts: parsed.data.allowShorts,
      allocationPct: parsed.data.allocationPct,
      maxOpenPositions: parsed.data.maxOpenPositions,
    });

    // Run a fast targeted initial regime evaluation on up to 12 selected symbols
    const uniqueSymbols = Array.from(
      new Set(parsed.data.symbols.map((s) => s.trim().toUpperCase())),
    ).slice(0, 12);

    const now = new Date();
    const toDate = now.toISOString().slice(0, 10);
    const fromObj = new Date(now);
    fromObj.setUTCDate(fromObj.getUTCDate() - 180);
    const fromDate = fromObj.toISOString().slice(0, 10);

    const hlPrices = await fetchHyperliquidXyzPrices().catch(
      () => ({} as Record<string, { price: number; venueSymbol: string }>),
    );

    const regimes: Record<string, AssetRegimeSnapshot> = {};
    const settled = await Promise.all(
      uniqueSymbols.map(async (sym) => {
        const market = inferSymbolMarket(sym);
        try {
          const hist = await fetchHistoricalCandles({
            symbol: sym,
            market,
            timeframe: "4h",
            fromDate,
            toDate,
            warmupBars: 200,
          });
          const hlQuote = market !== "CRYPTO" ? hlPrices[sym] : undefined;
          return computeAssetRegime(hist.candles, {
            symbol: sym,
            market,
            timeframe: "4h",
            livePriceOverride: hlQuote?.price,
            liveVenue:
              market === "CRYPTO"
                ? "BINANCE_24_7"
                : hlQuote
                  ? "HYPERLIQUID_24_7"
                  : "YAHOO_MARKET",
          });
        } catch {
          return null;
        }
      }),
    );

    for (const r of settled) {
      if (r) regimes[r.symbol] = r;
    }

    if (Object.keys(regimes).length > 0) {
      await runAutonomousPortfoliosEngine([], regimes, created.id);
    }

    const [portfolio, leaderboard] = await Promise.all([
      syncPaperPortfolio({ accountId: created.id, syncPrices: false }),
      syncAllPortfolios({ syncPrices: false }),
    ]);

    return NextResponse.json({ portfolio, leaderboard }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo crear la cartera.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
