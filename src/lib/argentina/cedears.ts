export type CurrencyMode = "USD" | "ARS";

export const CURRENCY_STORAGE_KEY = "quantradar-currency-mode";

export interface CedearSpec {
  bymaTicker: string;
  ratio: number;
  isProxy?: boolean;
  proxyNote?: string;
  /** True for Argentine companies trading directly as local stocks on BYMA */
  isLocalArg?: boolean;
}

/**
 * Verified BYMA CEDEAR conversion ratios (how many CEDEARs = 1 underlying US share/ETF).
 * Theoretical ARS price: (usdPrice * cclRate) / ratio.
 */
export const CEDEAR_SPECS: Record<string, CedearSpec> = {
  // Indices & ETFs
  SPY: { bymaTicker: "SPY", ratio: 60 },
  QQQ: { bymaTicker: "QQQ", ratio: 20 },
  DIA: { bymaTicker: "DIA", ratio: 20 },
  IWM: { bymaTicker: "IWM", ratio: 10 },
  GLD: { bymaTicker: "GLD", ratio: 50 },
  IBIT: { bymaTicker: "IBIT", ratio: 10 },
  // Tech, Software & AI
  AAPL: { bymaTicker: "AAPL", ratio: 20 },
  MSFT: { bymaTicker: "MSFT", ratio: 30 },
  NVDA: { bymaTicker: "NVDA", ratio: 24 },
  GOOGL: { bymaTicker: "GOOGL", ratio: 58 },
  AMZN: { bymaTicker: "AMZN", ratio: 144 },
  META: { bymaTicker: "META", ratio: 24 },
  TSLA: { bymaTicker: "TSLA", ratio: 15 },
  AMD: { bymaTicker: "AMD", ratio: 10 },
  AVGO: { bymaTicker: "AVGO", ratio: 39 },
  TSM: { bymaTicker: "TSM", ratio: 9 },
  NFLX: { bymaTicker: "NFLX", ratio: 48 },
  ORCL: { bymaTicker: "ORCL", ratio: 3 },
  IBM: { bymaTicker: "IBM", ratio: 15 },
  PLTR: { bymaTicker: "PLTR", ratio: 3 },
  MU: { bymaTicker: "MU", ratio: 5 },
  MELI: { bymaTicker: "MELI", ratio: 120 },
  // Quality, Finance & Income
  "BRK-B": { bymaTicker: "BRKB", ratio: 22 },
  BRKB: { bymaTicker: "BRKB", ratio: 22 },
  KO: { bymaTicker: "KO", ratio: 5 },
  JNJ: { bymaTicker: "JNJ", ratio: 15 },
  PG: { bymaTicker: "PG", ratio: 15 },
  JPM: { bymaTicker: "JPM", ratio: 15 },
  V: { bymaTicker: "V", ratio: 18 },
  PBR: { bymaTicker: "PBR", ratio: 1 },
  // Common proxies for commodities/crypto traded via ETF CEDEARs on BYMA
  GOLD: {
    bymaTicker: "GLD",
    ratio: 50,
    isProxy: true,
    proxyNote: "Vía CEDEAR GLD",
  },
  BTCUSDT: {
    bymaTicker: "IBIT",
    ratio: 10,
    isProxy: true,
    proxyNote: "Vía CEDEAR IBIT",
  },
  // Pharma, Biotech & Healthcare
  MRNA: { bymaTicker: "MRNA", ratio: 19 },
  LLY: { bymaTicker: "LLY", ratio: 56 },
  NVO: { bymaTicker: "NVO", ratio: 10 },
  PFE: { bymaTicker: "PFE", ratio: 4 },
  ABBV: { bymaTicker: "ABBV", ratio: 10 },
  UNH: { bymaTicker: "UNH", ratio: 33 },
  MRK: { bymaTicker: "MRK", ratio: 5 },
  AMGN: { bymaTicker: "AMGN", ratio: 30 },
  GILD: { bymaTicker: "GILD", ratio: 4 },
  BMY: { bymaTicker: "BMY", ratio: 3 },
  AZN: { bymaTicker: "AZN", ratio: 2 },
  // Consumer, Retail, Finance & Industrials
  WMT: { bymaTicker: "WMT", ratio: 18 },
  COST: { bymaTicker: "COST", ratio: 48 },
  MCD: { bymaTicker: "MCD", ratio: 24 },
  SBUX: { bymaTicker: "SBUX", ratio: 12 },
  NKE: { bymaTicker: "NKE", ratio: 12 },
  DIS: { bymaTicker: "DISN", ratio: 12 },
  PEP: { bymaTicker: "PEP", ratio: 18 },
  HD: { bymaTicker: "HD", ratio: 32 },
  MA: { bymaTicker: "MA", ratio: 33 },
  BAC: { bymaTicker: "BAC", ratio: 4 },
  GS: { bymaTicker: "GS", ratio: 13 },
  C: { bymaTicker: "C", ratio: 3 },
  PYPL: { bymaTicker: "PYPL", ratio: 8 },
  NU: { bymaTicker: "NU", ratio: 2 },
  BABA: { bymaTicker: "BABA", ratio: 9 },
  UBER: { bymaTicker: "UBER", ratio: 2 },
  SPOT: { bymaTicker: "SPOT", ratio: 28 },
  SHOP: { bymaTicker: "SHOP", ratio: 107 },
  CRM: { bymaTicker: "CRM", ratio: 18 },
  ADBE: { bymaTicker: "ADBE", ratio: 44 },
  INTC: { bymaTicker: "INTC", ratio: 5 },
  QCOM: { bymaTicker: "QCOM", ratio: 11 },
  TXN: { bymaTicker: "TXN", ratio: 9 },
  XOM: { bymaTicker: "XOM", ratio: 10 },
  CVX: { bymaTicker: "CVX", ratio: 16 },
  CAT: { bymaTicker: "CAT", ratio: 20 },
  BA: { bymaTicker: "BA", ratio: 24 },
  LMT: { bymaTicker: "LMT", ratio: 20 },
  GE: { bymaTicker: "GE", ratio: 8 },
  GLOB: { bymaTicker: "GLOB", ratio: 18 },
  // Argentine companies (local BYMA stocks / ADRs)
  YPF: { bymaTicker: "YPFD", ratio: 1, isLocalArg: true },
  GGAL: { bymaTicker: "GGAL", ratio: 10, isLocalArg: true },
  BMA: { bymaTicker: "BMA", ratio: 10, isLocalArg: true },
  PAM: { bymaTicker: "PAMP", ratio: 25, isLocalArg: true },
  VIST: { bymaTicker: "VIST", ratio: 3 },
  TGS: { bymaTicker: "TGSU2", ratio: 5, isLocalArg: true },
  CEPU: { bymaTicker: "CEPU", ratio: 10, isLocalArg: true },
  BBAR: { bymaTicker: "BBAR", ratio: 3, isLocalArg: true },
  LOMA: { bymaTicker: "LOMA", ratio: 5, isLocalArg: true },
  CRESY: { bymaTicker: "CRES", ratio: 10, isLocalArg: true },
  IRS: { bymaTicker: "IRSA", ratio: 10, isLocalArg: true },
  EDN: { bymaTicker: "EDN", ratio: 20, isLocalArg: true },
  SUPV: { bymaTicker: "SUPV", ratio: 5, isLocalArg: true },
};

export interface ArgentinaMacroData {
  live: {
    ccl: number;
    mep: number;
    oficial: number;
    blue: number;
    updatedAt: string;
  };
  annualMacro: Record<
    number,
    {
      inflationPct: number;
      cclStart: number;
      cclEnd: number;
      cclChangePct: number;
    }
  >;
  cclHistory: Array<{ date: string; sell: number }>;
  inflationMonthly: Array<{ date: string; pct: number }>;
  fallback: boolean;
}

export function isValidCurrencyMode(value: unknown): value is CurrencyMode {
  return value === "USD" || value === "ARS";
}

export function getCedearSpec(symbol: string): CedearSpec | null {
  const clean = symbol.trim().toUpperCase();
  return CEDEAR_SPECS[clean] ?? null;
}

export function computeCedearPriceArs(
  usdPrice: number,
  cclRate: number,
  ratio: number,
): number {
  if (!Number.isFinite(usdPrice) || !Number.isFinite(cclRate) || !Number.isFinite(ratio)) {
    return 0;
  }
  if (usdPrice <= 0 || cclRate <= 0 || ratio <= 0) return 0;
  return (usdPrice * cclRate) / ratio;
}

export function formatArs(amount: number, decimals = 0): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
  return `ARS $${safe.toLocaleString("es-AR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatUsdExact(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
  return `US$ ${safe.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export interface SimulationArsSummary {
  cclStart: number;
  cclEnd: number;
  cclChangePct: number;
  startUsd: number;
  endUsd: number;
  startArs: number;
  endArs: number;
  usdReturnPct: number;
  arsReturnPct: number;
}

/**
 * Single source of truth for ARS & USD simulation returns so every card, banner,
 * and chart agrees to the exact peso and exact percentage with zero drift.
 */
export function computeSimulationArsSummary(params: {
  startUsd: number;
  endUsd: number;
  fromDate: string;
  toDate: string;
  macro: ArgentinaMacroData;
  isYearToDate?: boolean;
  monthlyDeposits?: Array<{ month: string; depositedUsd: number }>;
}): SimulationArsSummary {
  const { startUsd, endUsd, fromDate, toDate, macro, isYearToDate, monthlyDeposits } = params;
  const fallbackCcl = macro.live.ccl > 0 ? macro.live.ccl : 1750;
  const cclStart = findCclForDate(macro.cclHistory, fromDate, fallbackCcl);
  const cclEnd = isYearToDate ? fallbackCcl : findCclForDate(macro.cclHistory, toDate, fallbackCcl);

  let startArs = startUsd * cclStart;
  if (monthlyDeposits && monthlyDeposits.length > 0) {
    startArs = monthlyDeposits.reduce((sum, dep) => {
      const depCcl = findCclForDate(macro.cclHistory, `${dep.month}-01`, fallbackCcl);
      return sum + dep.depositedUsd * depCcl;
    }, 0);
  }

  const endArs = endUsd * cclEnd;
  const usdReturnPct = startUsd > 0 ? ((endUsd - startUsd) / startUsd) * 100 : 0;
  const arsReturnPct = startArs > 0 ? ((endArs - startArs) / startArs) * 100 : 0;
  const cclChangePct = cclStart > 0 ? ((cclEnd - cclStart) / cclStart) * 100 : 0;

  return {
    cclStart,
    cclEnd,
    cclChangePct,
    startUsd,
    endUsd,
    startArs,
    endArs,
    usdReturnPct,
    arsReturnPct,
  };
}

export function findCclForDate(
  cclHistory: Array<{ date: string; sell: number }>,
  dateStr: string,
  fallbackRate: number,
): number {
  if (!cclHistory || cclHistory.length === 0) return fallbackRate;
  let lastValid = cclHistory[0].sell;
  for (let i = 0; i < cclHistory.length; i++) {
    const item = cclHistory[i];
    if (item.date <= dateStr) {
      if (item.sell > 0) lastValid = item.sell;
    } else {
      break;
    }
  }
  return lastValid > 0 ? lastValid : fallbackRate;
}

export function computeCumulativeInflationPct(
  inflationMonthly: Array<{ date: string; pct: number }>,
  fromDate: string,
  toDate: string,
): number {
  if (!inflationMonthly || inflationMonthly.length === 0) return 0;
  let factor = 1;
  for (const item of inflationMonthly) {
    if (item.date >= fromDate && item.date <= toDate && Number.isFinite(item.pct)) {
      factor *= 1 + item.pct / 100;
    }
  }
  return Math.round((factor - 1) * 1000) / 10;
}

export interface ArsPerformanceResult {
  usdReturnPct: number;
  arsReturnPct: number;
  inflationPct: number;
  realVsInflationPct: number;
  cclChangePct: number;
}

export function computeArsPerformance(params: {
  usdReturnPct: number;
  fromDate: string;
  toDate: string;
  macro: ArgentinaMacroData;
}): ArsPerformanceResult {
  const { usdReturnPct, fromDate, toDate, macro } = params;
  const fallbackCcl = macro.live.ccl || 1750;
  const cclStart = findCclForDate(macro.cclHistory, fromDate, fallbackCcl);
  const cclEnd = findCclForDate(macro.cclHistory, toDate, fallbackCcl);

  const cclFactor = cclStart > 0 ? cclEnd / cclStart : 1;
  const cclChangePct = Math.round((cclFactor - 1) * 1000) / 10;

  const usdFactor = 1 + usdReturnPct / 100;
  const arsFactor = usdFactor * cclFactor;
  const arsReturnPct = Math.round((arsFactor - 1) * 1000) / 10;

  const inflationPct = computeCumulativeInflationPct(
    macro.inflationMonthly,
    fromDate,
    toDate,
  );
  const infFactor = 1 + inflationPct / 100;
  const realVsInflationPct =
    infFactor > 0 ? Math.round((arsFactor / infFactor - 1) * 1000) / 10 : arsReturnPct;

  return {
    usdReturnPct: Math.round(usdReturnPct * 10) / 10,
    arsReturnPct,
    inflationPct,
    realVsInflationPct,
    cclChangePct,
  };
}

export function isPortfolioCedearFriendly(symbols: string[]): boolean {
  return symbols.length > 0 && symbols.every((s) => Boolean(getCedearSpec(s)));
}
