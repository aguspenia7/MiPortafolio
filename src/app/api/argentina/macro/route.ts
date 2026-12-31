import { NextResponse } from "next/server";
import {
  ArgentinaMacroData,
  computeCumulativeInflationPct,
  findCclForDate,
} from "@/lib/argentina/cedears";
import { TtlCache } from "@/lib/market/cache";

export const dynamic = "force-dynamic";

const macroCache = new TtlCache<ArgentinaMacroData>(30 * 60_000, 4);

const FALLBACK_MACRO: ArgentinaMacroData = {
  live: {
    ccl: 1750,
    mep: 1665,
    oficial: 1655,
    blue: 1715,
    updatedAt: new Date().toISOString(),
  },
  annualMacro: {
    2024: { inflationPct: 117.8, cclStart: 970, cclEnd: 1185, cclChangePct: 22.2 },
    2025: { inflationPct: 31.5, cclStart: 1185, cclEnd: 1480, cclChangePct: 24.9 },
    2026: { inflationPct: 24.0, cclStart: 1480, cclEnd: 1750, cclChangePct: 18.2 },
  },
  cclHistory: [
    { date: "2024-01-01", sell: 970 },
    { date: "2024-12-31", sell: 1185 },
    { date: "2025-12-31", sell: 1480 },
    { date: "2026-12-31", sell: 1750 },
  ],
  inflationMonthly: [],
  fallback: true,
};

interface DolarApiRow {
  casa?: string;
  venta?: number;
  compra?: number;
  fechaActualizacion?: string;
}

interface CclHistRow {
  fecha?: string;
  venta?: number;
}

interface InflationRow {
  fecha?: string;
  valor?: number;
}

export async function GET() {
  const cached = macroCache.get("ar-macro");
  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    const [dolaresRes, cclHistRes, infRes] = await Promise.all([
      fetch("https://dolarapi.com/v1/dolares", {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }),
      fetch("https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui", {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }),
      fetch("https://api.argentinadatos.com/v1/finanzas/indices/inflacion", {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }),
    ]);

    const dolaresJson = dolaresRes.ok ? ((await dolaresRes.json()) as DolarApiRow[]) : [];
    const cclHistJson = cclHistRes.ok ? ((await cclHistRes.json()) as CclHistRow[]) : [];
    const infJson = infRes.ok ? ((await infRes.json()) as InflationRow[]) : [];

    const byCasa = new Map<string, DolarApiRow>();
    for (const row of dolaresJson) {
      if (row.casa) byCasa.set(row.casa.toLowerCase(), row);
    }

    const cclLive = byCasa.get("contadoconliqui")?.venta ?? FALLBACK_MACRO.live.ccl;
    const mepLive = byCasa.get("bolsa")?.venta ?? FALLBACK_MACRO.live.mep;
    const oficialLive = byCasa.get("oficial")?.venta ?? FALLBACK_MACRO.live.oficial;
    const blueLive = byCasa.get("blue")?.venta ?? FALLBACK_MACRO.live.blue;
    const updatedAt =
      byCasa.get("contadoconliqui")?.fechaActualizacion ?? new Date().toISOString();

    const cclHistory = cclHistJson
      .filter(
        (r): r is { fecha: string; venta: number } =>
          typeof r.fecha === "string" &&
          r.fecha >= "2023-12-01" &&
          typeof r.venta === "number" &&
          r.venta > 0,
      )
      .map((r) => ({ date: r.fecha.slice(0, 10), sell: r.venta }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const inflationMonthly = infJson
      .filter(
        (r): r is { fecha: string; valor: number } =>
          typeof r.fecha === "string" &&
          r.fecha >= "2024-01-01" &&
          typeof r.valor === "number" &&
          Number.isFinite(r.valor),
      )
      .map((r) => ({ date: r.fecha.slice(0, 10), pct: r.valor }))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (cclHistory.length === 0 && dolaresJson.length === 0) {
      return NextResponse.json(FALLBACK_MACRO);
    }

    const currentYear = new Date().getUTCFullYear();
    const years = Array.from(new Set([2024, 2025, 2026, currentYear])).sort();
    const annualMacro: ArgentinaMacroData["annualMacro"] = {};

    for (const yr of years) {
      const fromDate = `${yr}-01-01`;
      const toDate = `${yr}-12-31`;
      const cclStart = findCclForDate(cclHistory, fromDate, cclLive);
      const cclEnd =
        yr >= currentYear ? cclLive : findCclForDate(cclHistory, toDate, cclLive);
      const cclChangePct =
        cclStart > 0 ? Math.round(((cclEnd - cclStart) / cclStart) * 1000) / 10 : 0;
      const inflationPct =
        inflationMonthly.length > 0
          ? computeCumulativeInflationPct(inflationMonthly, fromDate, toDate)
          : (FALLBACK_MACRO.annualMacro[yr]?.inflationPct ?? 0);

      annualMacro[yr] = {
        inflationPct,
        cclStart: Math.round(cclStart * 100) / 100,
        cclEnd: Math.round(cclEnd * 100) / 100,
        cclChangePct,
      };
    }

    const payload: ArgentinaMacroData = {
      live: {
        ccl: Math.round(cclLive * 100) / 100,
        mep: Math.round(mepLive * 100) / 100,
        oficial: Math.round(oficialLive * 100) / 100,
        blue: Math.round(blueLive * 100) / 100,
        updatedAt,
      },
      annualMacro,
      cclHistory,
      inflationMonthly,
      fallback: false,
    };

    macroCache.set("ar-macro", payload);
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(FALLBACK_MACRO);
  }
}
