import { InvestorStrategyId, RiskProfile } from "@/lib/paper/presets";
import { PayoutFrequency, QualityTier, getAssetProfile } from "./fundamentals";

export type DividendProfileId =
  | "CONSERVADOR"
  | "EQUILIBRADO"
  | "RENTA_ALTA"
  | "EXTREMISTA";

export interface DividendHoldingDef {
  symbol: string;
  weightPct: number;
}

export interface DividendProfileDef {
  id: DividendProfileId;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  riskLabel: string;
  riskTone: "LOW" | "MEDIUM" | "HIGH" | "EXTREME";
  riskWarning?: string;
  portfolioRiskProfile: RiskProfile;
  investorStrategy: InvestorStrategyId;
  minCashReservePct: number;
  expectedPriceGrowthPct: number; // Conservative assumption for base capital appreciation
  holdings: DividendHoldingDef[];
}

export const DIVIDEND_PROFILES: Record<DividendProfileId, DividendProfileDef> = {
  CONSERVADOR: {
    id: "CONSERVADOR",
    label: "Conservador (Creciente y Seguro)",
    shortLabel: "Conservador",
    tagline: "Protege el capital y sube el dividendo todos los años",
    description:
      "Empresas Dividend Kings, ETFs de calidad y bonos cortos del Tesoro USA. Menor rendimiento inicial pero altísima seguridad y crecimiento compuesto.",
    riskLabel: "Riesgo bajo",
    riskTone: "LOW",
    portfolioRiskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 15,
    expectedPriceGrowthPct: 5.0,
    holdings: [
      { symbol: "SCHD", weightPct: 25 },
      { symbol: "VIG", weightPct: 15 },
      { symbol: "KO", weightPct: 10 },
      { symbol: "PG", weightPct: 10 },
      { symbol: "JNJ", weightPct: 10 },
      { symbol: "SHY", weightPct: 15 },
      { symbol: "BND", weightPct: 15 },
    ],
  },
  EQUILIBRADO: {
    id: "EQUILIBRADO",
    label: "Equilibrado (Renta Mensual + Calidad)",
    shortLabel: "Equilibrado",
    tagline: "Flujo mensual constante sin sacrificar solidez",
    description:
      "Combina el motor de calidad SCHD/VYM con pagadores mensuales líderes (Realty Income, JEPI, Main Street Capital) y bonos corporativos IG.",
    riskLabel: "Riesgo moderado",
    riskTone: "MEDIUM",
    portfolioRiskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 15,
    expectedPriceGrowthPct: 3.5,
    holdings: [
      { symbol: "SCHD", weightPct: 25 },
      { symbol: "O", weightPct: 15 },
      { symbol: "JEPI", weightPct: 15 },
      { symbol: "VYM", weightPct: 15 },
      { symbol: "MAIN", weightPct: 10 },
      { symbol: "KO", weightPct: 10 },
      { symbol: "LQD", weightPct: 10 },
    ],
  },
  RENTA_ALTA: {
    id: "RENTA_ALTA",
    label: "Alto Flujo (Vivir de Rentas Hoy)",
    shortLabel: "Alto Flujo",
    tagline: "Maximiza el ingreso mensual actual con crédito y opciones",
    description:
      "Diseñado para quienes priorizan cobrar fuerte desde el primer año mediante ETFs de primas (JEPI/JEPQ), crédito privado (ARCC/MAIN) y bonos high yield.",
    riskLabel: "Riesgo alto",
    riskTone: "HIGH",
    portfolioRiskProfile: "MODERADO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 12,
    expectedPriceGrowthPct: 1.5,
    holdings: [
      { symbol: "JEPI", weightPct: 20 },
      { symbol: "JEPQ", weightPct: 20 },
      { symbol: "ARCC", weightPct: 15 },
      { symbol: "O", weightPct: 15 },
      { symbol: "MAIN", weightPct: 10 },
      { symbol: "MO", weightPct: 10 },
      { symbol: "HYG", weightPct: 10 },
    ],
  },
  EXTREMISTA: {
    id: "EXTREMISTA",
    label: "Extremista (Ultra-Yield 11%+)",
    shortLabel: "Extremista",
    tagline: "Rendimiento máximo a costa de erosión y volatilidad",
    description:
      "ETFs de covered calls agresivos (QYLD/XYLD/JEPQ), mREITs apalancados (AGNC) y energéticas de alto riesgo (PBR).",
    riskLabel: "Riesgo extremo",
    riskTone: "EXTREME",
    riskWarning:
      "Advertencia importante: los rendimientos superiores al 10%–14% conllevan riesgo real de pérdida de capital (erosión de NAV), recortes bruscos de dividendos en recesiones y menor retorno total a largo plazo que carteras de calidad.",
    portfolioRiskProfile: "AGRESIVO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 10,
    expectedPriceGrowthPct: -1.5,
    holdings: [
      { symbol: "JEPQ", weightPct: 20 },
      { symbol: "QYLD", weightPct: 15 },
      { symbol: "XYLD", weightPct: 15 },
      { symbol: "AGNC", weightPct: 15 },
      { symbol: "PBR", weightPct: 15 },
      { symbol: "ARCC", weightPct: 10 },
      { symbol: "MO", weightPct: 10 },
    ],
  },
};

export const DIVIDEND_PROFILE_LIST: DividendProfileDef[] = [
  DIVIDEND_PROFILES.CONSERVADOR,
  DIVIDEND_PROFILES.EQUILIBRADO,
  DIVIDEND_PROFILES.RENTA_ALTA,
  DIVIDEND_PROFILES.EXTREMISTA,
];

/**
 * 100% BYMA-operable dividend profiles for Argentine investors (CEDEARs + local dividend payers).
 * Dividends on CEDEARs are credited directly in USD Cable/MEP in local brokers.
 */
export const ARGENTINA_DIVIDEND_PROFILES: Record<DividendProfileId, DividendProfileDef> = {
  CONSERVADOR: {
    id: "CONSERVADOR",
    label: "Conservador (CEDEARs Seguros)",
    shortLabel: "Conservador",
    tagline: "Empresas históricas globales operables en pesos",
    description:
      "Coca-Cola, Procter & Gamble, Johnson & Johnson, S&P 500 y Dow Jones vía CEDEARs. Máxima estabilidad y dividendos en dólares crecientes.",
    riskLabel: "Riesgo bajo",
    riskTone: "LOW",
    portfolioRiskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 15,
    expectedPriceGrowthPct: 5.5,
    holdings: [
      { symbol: "KO", weightPct: 20 },
      { symbol: "PG", weightPct: 20 },
      { symbol: "JNJ", weightPct: 20 },
      { symbol: "SPY", weightPct: 20 },
      { symbol: "DIA", weightPct: 20 },
    ],
  },
  EQUILIBRADO: {
    id: "EQUILIBRADO",
    label: "Equilibrado (Calidad + Renta BYMA)",
    shortLabel: "Equilibrado",
    tagline: "Equilibrio entre empresas estables y mayor dividendo",
    description:
      "Combina líderes defensivos (KO, JNJ, PG, IBM, JPMorgan) con una cuota controlada de Petrobras (10%) para elevar el flujo anual en dólares.",
    riskLabel: "Riesgo moderado",
    riskTone: "MEDIUM",
    portfolioRiskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 15,
    expectedPriceGrowthPct: 4.0,
    holdings: [
      { symbol: "KO", weightPct: 20 },
      { symbol: "JNJ", weightPct: 20 },
      { symbol: "IBM", weightPct: 20 },
      { symbol: "JPM", weightPct: 15 },
      { symbol: "PG", weightPct: 15 },
      { symbol: "PBR", weightPct: 10 },
    ],
  },
  RENTA_ALTA: {
    id: "RENTA_ALTA",
    label: "Alto Flujo (CEDEARs + Bancos Arg)",
    shortLabel: "Alto Flujo",
    tagline: "Más flujo anual mezclando PBR, IBM y bancos locales",
    description:
      "Aumenta la exposición a Petrobras (30%) y suma bancos argentinos pagadores de dividendos (Macro y Galicia) junto a anclas defensivas.",
    riskLabel: "Riesgo alto",
    riskTone: "HIGH",
    portfolioRiskProfile: "MODERADO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 12,
    expectedPriceGrowthPct: 2.5,
    holdings: [
      { symbol: "PBR", weightPct: 30 },
      { symbol: "IBM", weightPct: 20 },
      { symbol: "KO", weightPct: 15 },
      { symbol: "JNJ", weightPct: 15 },
      { symbol: "BMA", weightPct: 10 },
      { symbol: "GGAL", weightPct: 10 },
    ],
  },
  EXTREMISTA: {
    id: "EXTREMISTA",
    label: "Extremista (Ultra-Yield BYMA)",
    shortLabel: "Extremista",
    tagline: "Máximo rendimiento de dividendos con riesgo político/cíclico",
    description:
      "Concentrada en Petrobras (50%) y acciones argentinas pagadoras (Macro, Galicia, Central Puerto, BBVA). Alto potencial de renta pero fuertes altibajos.",
    riskLabel: "Riesgo extremo",
    riskTone: "EXTREME",
    riskWarning:
      "Advertencia importante: esta cartera concentra riesgo político, cambiario y cíclico (Brasil y Argentina). Los dividendos pueden variar o suspenderse según resultados y regulaciones.",
    portfolioRiskProfile: "AGRESIVO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 10,
    expectedPriceGrowthPct: 1.0,
    holdings: [
      { symbol: "PBR", weightPct: 50 },
      { symbol: "BMA", weightPct: 15 },
      { symbol: "GGAL", weightPct: 15 },
      { symbol: "CEPU", weightPct: 10 },
      { symbol: "BBAR", weightPct: 10 },
    ],
  },
};

export const ARGENTINA_DIVIDEND_PROFILE_LIST: DividendProfileDef[] = [
  ARGENTINA_DIVIDEND_PROFILES.CONSERVADOR,
  ARGENTINA_DIVIDEND_PROFILES.EQUILIBRADO,
  ARGENTINA_DIVIDEND_PROFILES.RENTA_ALTA,
  ARGENTINA_DIVIDEND_PROFILES.EXTREMISTA,
];

export interface DividendAssetBreakdown {
  symbol: string;
  companyName: string;
  sector: string;
  qualityTier: QualityTier;
  payoutFrequency: PayoutFrequency;
  weightPct: number;
  capitalUsd: number;
  grossYieldPct: number;
  netYieldPct: number;
  divGrowth5yPct: number;
  annualGrossUsd: number;
  annualNetUsd: number;
  monthlyNetUsd: number;
}

export interface DividendProjectionPoint {
  year: number;
  capitalNoDrip: number;
  annualDivNoDrip: number;
  monthlyDivNoDrip: number;
  capitalWithDrip: number;
  annualDivWithDrip: number;
  monthlyDivWithDrip: number;
}

export interface DividendCalculationResult {
  profile: DividendProfileDef;
  capitalUsd: number;
  taxWithholdingPct: number;
  weightedGrossYieldPct: number;
  weightedNetYieldPct: number;
  weightedDivGrowthPct: number;
  annualGrossUsd: number;
  annualNetUsd: number;
  monthlyNetUsd: number;
  dailyNetUsd: number;
  capitalFor1000MonthlyUsd: number;
  perAsset: DividendAssetBreakdown[];
  projection: DividendProjectionPoint[];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Pure, browser-safe dividend calculator and 10-year DRIP projection engine.
 * Works identically on client and server without external network or Prisma calls.
 */
export function calculateDividendProjection(input: {
  capitalUsd: number;
  profileId: DividendProfileId;
  marketRegion?: "AR" | "INTL";
  taxWithholdingPct?: number; // 0, 15, or 30
  years?: number;
}): DividendCalculationResult {
  const catalog =
    input.marketRegion === "AR" ? ARGENTINA_DIVIDEND_PROFILES : DIVIDEND_PROFILES;
  const profile = catalog[input.profileId];
  const capitalUsd = Math.max(100, Number.isFinite(input.capitalUsd) ? input.capitalUsd : 100000);
  const taxWithholdingPct = Math.max(0, Math.min(40, input.taxWithholdingPct ?? 0));
  const taxFactor = 1 - taxWithholdingPct / 100;
  const years = Math.max(1, Math.min(30, Math.round(input.years ?? 10)));

  const weightSum = profile.holdings.reduce((a, h) => a + h.weightPct, 0) || 100;

  let weightedGrossYield = 0;
  let weightedDivGrowth = 0;
  const perAsset: DividendAssetBreakdown[] = profile.holdings.map((h) => {
    const p = getAssetProfile(h.symbol);
    const normWeight = h.weightPct / weightSum;
    const allocUsd = capitalUsd * normWeight;
    const grossYieldPct = p.dividendYieldPct;
    const netYieldPct = grossYieldPct * taxFactor;
    const annualGrossUsd = allocUsd * (grossYieldPct / 100);
    const annualNetUsd = allocUsd * (netYieldPct / 100);

    weightedGrossYield += normWeight * grossYieldPct;
    weightedDivGrowth += normWeight * p.dividendGrowth5yPct;

    return {
      symbol: h.symbol,
      companyName: p.companyName,
      sector: p.sector,
      qualityTier: p.qualityTier,
      payoutFrequency: p.payoutFrequency,
      weightPct: round2(normWeight * 100),
      capitalUsd: round2(allocUsd),
      grossYieldPct: round2(grossYieldPct),
      netYieldPct: round2(netYieldPct),
      divGrowth5yPct: round2(p.dividendGrowth5yPct),
      annualGrossUsd: round2(annualGrossUsd),
      annualNetUsd: round2(annualNetUsd),
      monthlyNetUsd: round2(annualNetUsd / 12),
    };
  });

  const weightedGrossYieldPct = round2(weightedGrossYield);
  const weightedNetYieldPct = round2(weightedGrossYield * taxFactor);
  const weightedDivGrowthPct = round2(weightedDivGrowth);
  const annualGrossUsd = round2(capitalUsd * (weightedGrossYield / 100));
  const annualNetUsd = round2(annualGrossUsd * taxFactor);
  const monthlyNetUsd = round2(annualNetUsd / 12);
  const dailyNetUsd = round2(annualNetUsd / 365);
  const capitalFor1000MonthlyUsd =
    weightedNetYieldPct > 0.1
      ? Math.round((12000 / (weightedNetYieldPct / 100)))
      : 0;

  // 10-year projection: Cash-out (no DRIP) vs Reinvesting Dividends (DRIP)
  const priceRate = profile.expectedPriceGrowthPct / 100;
  const divGrowthRate = weightedDivGrowthPct / 100;
  const netYieldDec = weightedNetYieldPct / 100;

  const projection: DividendProjectionPoint[] = [];
  let capNoDrip = capitalUsd;
  let divNoDrip = annualNetUsd;
  let capWithDrip = capitalUsd;

  for (let y = 1; y <= years; y++) {
    if (y === 1) {
      divNoDrip = annualNetUsd;
    } else {
      capNoDrip = capNoDrip * (1 + priceRate);
      divNoDrip = divNoDrip * (1 + divGrowthRate);
    }

    // DRIP compounds both underlying price drift and reinvested net dividend
    const effectiveDripYield =
      netYieldDec * Math.pow(1 + divGrowthRate, Math.max(0, y - 1)) / Math.pow(1 + priceRate, Math.max(0, y - 1));
    const cappedYield = Math.max(0, Math.min(0.22, effectiveDripYield));
    const divWithDrip = capWithDrip * cappedYield;

    projection.push({
      year: y,
      capitalNoDrip: round2(capNoDrip),
      annualDivNoDrip: round2(divNoDrip),
      monthlyDivNoDrip: round2(divNoDrip / 12),
      capitalWithDrip: round2(capWithDrip),
      annualDivWithDrip: round2(divWithDrip),
      monthlyDivWithDrip: round2(divWithDrip / 12),
    });

    capWithDrip = capWithDrip * (1 + priceRate) + divWithDrip;
  }

  return {
    profile,
    capitalUsd: round2(capitalUsd),
    taxWithholdingPct,
    weightedGrossYieldPct,
    weightedNetYieldPct,
    weightedDivGrowthPct,
    annualGrossUsd,
    annualNetUsd,
    monthlyNetUsd,
    dailyNetUsd,
    capitalFor1000MonthlyUsd,
    perAsset,
    projection,
  };
}
