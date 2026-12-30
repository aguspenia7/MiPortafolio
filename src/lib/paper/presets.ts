import { COMMODITY_YAHOO_MAP } from "@/lib/market/perps";
import { MarketType } from "@/lib/types";

export type PortfolioCategory =
  | "MULTI"
  | "TECH"
  | "AI"
  | "SP500_BONDS"
  | "GOLD"
  | "CRYPTO"
  | "COMMODITIES"
  | "CUSTOM";

export type RiskProfile = "CONSERVADOR" | "MODERADO" | "AGRESIVO";

export interface PresetPortfolioDef {
  id: string;
  name: string;
  description: string;
  category: PortfolioCategory;
  riskProfile: RiskProfile;
  /** Empty array = all Radar watchlist symbols */
  symbols: string[];
  allowShorts: boolean;
  maxLeverage: number;
  autoLeverage: boolean;
  allocationPct: number;
  maxOpenPositions: number;
  initialBalance: number;
}

export interface PortfolioThemeDef {
  id: string;
  label: string;
  shortDesc: string;
  category: PortfolioCategory;
  suggestedRisk: RiskProfile;
  symbols: string[];
  badgeClass: string;
}

export const CATEGORY_META: Record<
  PortfolioCategory,
  { label: string; badgeClass: string; dotClass: string }
> = {
  MULTI: {
    label: "Multi-Activo",
    badgeClass: "border-cyan-500/35 bg-cyan-500/10 text-cyan-200",
    dotClass: "bg-cyan-400",
  },
  TECH: {
    label: "Tecnológicas",
    badgeClass: "border-blue-500/35 bg-blue-500/10 text-blue-200",
    dotClass: "bg-blue-400",
  },
  AI: {
    label: "IA & Semis",
    badgeClass: "border-violet-500/35 bg-violet-500/10 text-violet-200",
    dotClass: "bg-violet-400",
  },
  SP500_BONDS: {
    label: "S&P 500 & Bonos",
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
    dotClass: "bg-emerald-400",
  },
  GOLD: {
    label: "Oro & Refugio",
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-200",
    dotClass: "bg-amber-400",
  },
  CRYPTO: {
    label: "Cripto 24/7",
    badgeClass: "border-orange-500/35 bg-orange-500/10 text-orange-200",
    dotClass: "bg-orange-400",
  },
  COMMODITIES: {
    label: "Materias Primas",
    badgeClass: "border-yellow-500/35 bg-yellow-500/10 text-yellow-200",
    dotClass: "bg-yellow-400",
  },
  CUSTOM: {
    label: "Personalizada",
    badgeClass: "border-pink-500/35 bg-pink-500/10 text-pink-200",
    dotClass: "bg-pink-400",
  },
};

export const RISK_PROFILE_DEFAULTS: Record<
  RiskProfile,
  {
    label: string;
    description: string;
    maxLeverage: number;
    allowShorts: boolean;
    allocationPct: number;
    maxOpenPositions: number;
    badgeClass: string;
  }
> = {
  CONSERVADOR: {
    label: "Conservador",
    description: "Spot x1 sin liquidación, solo compras en tendencia alcista y rotación defensiva.",
    maxLeverage: 1,
    allowShorts: false,
    allocationPct: 24,
    maxOpenPositions: 4,
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
  },
  MODERADO: {
    label: "Moderado",
    description: "Palanca controlada hasta x3 con largos y cortos tácticos según régimen.",
    maxLeverage: 3,
    allowShorts: true,
    allocationPct: 18,
    maxOpenPositions: 5,
    badgeClass: "border-cyan-500/35 bg-cyan-500/10 text-cyan-300",
  },
  AGRESIVO: {
    label: "Agresivo",
    description: "Palanca dinámica hasta x5 buscando maximizar el retorno porcentual anual.",
    maxLeverage: 5,
    allowShorts: true,
    allocationPct: 18,
    maxOpenPositions: 5,
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-200",
  },
};

export const PORTFOLIO_THEMES: PortfolioThemeDef[] = [
  {
    id: "tech",
    label: "Tecnológicas Big Tech",
    shortDesc: "Gigantes de software, nube, ciberseguridad y consumo digital.",
    category: "TECH",
    suggestedRisk: "MODERADO",
    symbols: ["AAPL", "MSFT", "GOOGL", "AMZN", "META", "NFLX", "ORCL", "QQQ", "CRWD", "PANW", "NOW", "IBM"],
    badgeClass: "border-blue-500/35 bg-blue-500/10 text-blue-200",
  },
  {
    id: "ai",
    label: "Inteligencia Artificial & Semis",
    shortDesc: "GPUs, memoria HBM, fundición, robótica y software de IA.",
    category: "AI",
    suggestedRisk: "AGRESIVO",
    symbols: ["NVDA", "AMD", "AVGO", "TSM", "ASML", "ARM", "MU", "PLTR", "SMCI", "MRVL", "SNDK", "TSLA"],
    badgeClass: "border-violet-500/35 bg-violet-500/10 text-violet-200",
  },
  {
    id: "sp500",
    label: "S&P 500 & Índices USA",
    shortDesc: "Exposición core diversificada al mercado accionario estadounidense.",
    category: "SP500_BONDS",
    suggestedRisk: "CONSERVADOR",
    symbols: ["SPY", "QQQ"],
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
  },
  {
    id: "bonds",
    label: "Bonos del Tesoro USA",
    shortDesc: "Renta fija americana corta, media y larga para rotación defensiva.",
    category: "SP500_BONDS",
    suggestedRisk: "CONSERVADOR",
    symbols: ["TLT", "IEF", "SHY", "BND"],
    badgeClass: "border-teal-500/35 bg-teal-500/10 text-teal-200",
  },
  {
    id: "gold",
    label: "Oro, Plata & Refugio",
    shortDesc: "Metales preciosos e industriales frente a inflación y volatilidad macro.",
    category: "GOLD",
    suggestedRisk: "CONSERVADOR",
    symbols: ["GOLD", "SILVER", "COPPER"],
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-200",
  },
  {
    id: "crypto",
    label: "Criptomonedas 24/7",
    shortDesc: "BTC, ETH y altcoins líquidas con ejecución continua 24/7.",
    category: "CRYPTO",
    suggestedRisk: "AGRESIVO",
    symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "LINKUSDT", "AVAXUSDT", "SUIUSDT", "AAVEUSDT"],
    badgeClass: "border-orange-500/35 bg-orange-500/10 text-orange-200",
  },
  {
    id: "commodities",
    label: "Energía & Materias Primas",
    shortDesc: "Petróleo Brent/WTI, gas natural y metales globales.",
    category: "COMMODITIES",
    suggestedRisk: "MODERADO",
    symbols: ["BRENTOIL", "CL", "NATGAS", "GOLD", "SILVER", "COPPER"],
    badgeClass: "border-yellow-500/35 bg-yellow-500/10 text-yellow-200",
  },
  {
    id: "space",
    label: "Espacio, Fintech & Pre-IPO",
    shortDesc: "Innovación disruptiva, exchanges crypto y mercados emergentes.",
    category: "CUSTOM",
    suggestedRisk: "AGRESIVO",
    symbols: ["SPCX", "RKLB", "COIN", "MSTR", "HOOD", "MELI", "RDDT"],
    badgeClass: "border-pink-500/35 bg-pink-500/10 text-pink-200",
  },
];

export const PRESET_PORTFOLIOS: PresetPortfolioDef[] = [
  {
    id: "default",
    name: "Radar Global (64 Activos)",
    description:
      "Cartera autónoma multi-activo que sigue las mejores señales validadas de todo el Radar 24/7.",
    category: "MULTI",
    riskProfile: "MODERADO",
    symbols: [],
    allowShorts: true,
    maxLeverage: 10,
    autoLeverage: true,
    allocationPct: 10,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-ai",
    name: "IA & Semiconductores",
    description:
      "Foco de alto crecimiento en GPUs, memoria, fundición e infraestructura de inteligencia artificial.",
    category: "AI",
    riskProfile: "AGRESIVO",
    symbols: ["NVDA", "AMD", "AVGO", "TSM", "ASML", "ARM", "MU", "PLTR", "SMCI", "MRVL", "SNDK", "TSLA"],
    allowShorts: true,
    maxLeverage: 5,
    autoLeverage: true,
    allocationPct: 18,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-tech",
    name: "Tecnológicas Big Tech",
    description:
      "Líderes tecnológicos de EE.UU. y ciberseguridad con rotación automática de momentum y señales.",
    category: "TECH",
    riskProfile: "MODERADO",
    symbols: ["AAPL", "MSFT", "GOOGL", "AMZN", "META", "NFLX", "ORCL", "QQQ", "CRWD", "PANW", "NOW", "IBM"],
    allowShorts: true,
    maxLeverage: 3,
    autoLeverage: true,
    allocationPct: 18,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-sp500-bonds",
    name: "S&P 500 & Bonos del Tesoro",
    description:
      "Estrategia clásica defensiva: rota entre renta variable USA (SPY/QQQ) y bonos del Tesoro (TLT/IEF/SHY/BND) sin apalancamiento.",
    category: "SP500_BONDS",
    riskProfile: "CONSERVADOR",
    symbols: ["SPY", "QQQ", "TLT", "IEF", "SHY", "BND"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 24,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "preset-gold",
    name: "Oro, Plata & Refugio",
    description:
      "Preservación de valor y captura de ciclos en metales preciosos y bonos cortos del Tesoro.",
    category: "GOLD",
    riskProfile: "CONSERVADOR",
    symbols: ["GOLD", "SILVER", "COPPER", "TLT", "SHY"],
    allowShorts: false,
    maxLeverage: 2,
    autoLeverage: true,
    allocationPct: 24,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "preset-crypto",
    name: "Cripto Líderes 24/7",
    description:
      "Principales criptomonedas operadas 24/7 sobre tendencias fuertes y patrones validados en Binance.",
    category: "CRYPTO",
    riskProfile: "AGRESIVO",
    symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "LINKUSDT", "AVAXUSDT", "SUIUSDT", "AAVEUSDT"],
    allowShorts: true,
    maxLeverage: 5,
    autoLeverage: true,
    allocationPct: 18,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-commodities",
    name: "Energía & Materias Primas",
    description:
      "Rotación global en petróleo Brent/WTI, gas natural, oro, plata y cobre según ciclos macro.",
    category: "COMMODITIES",
    riskProfile: "MODERADO",
    symbols: ["GOLD", "SILVER", "BRENTOIL", "CL", "COPPER", "NATGAS"],
    allowShorts: true,
    maxLeverage: 3,
    autoLeverage: true,
    allocationPct: 22,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "preset-all-weather",
    name: "All-Weather Macro",
    description:
      "Diversificación total entre acciones, bonos del Tesoro, oro, petróleo y Bitcoin en Spot x1.",
    category: "MULTI",
    riskProfile: "CONSERVADOR",
    symbols: ["SPY", "TLT", "IEF", "GOLD", "CL", "BTCUSDT"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 19,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
];

export function inferSymbolMarket(symbol: string): MarketType {
  const clean = symbol.trim().toUpperCase();
  if (COMMODITY_YAHOO_MAP[clean]) return "COMMODITIES";
  if (clean.endsWith("USDT") || clean.endsWith("BUSD") || clean.endsWith("USDC")) {
    return "CRYPTO";
  }
  return "USA";
}

export function parseSymbolsJson(symbolsJson: string): string[] {
  try {
    const parsed = JSON.parse(symbolsJson);
    if (Array.isArray(parsed)) {
      return parsed
        .map((s) => String(s).trim().toUpperCase())
        .filter((s) => s.length > 0);
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

export interface AnnualCycleProgress {
  year: number;
  dayOfYear: number;
  totalDaysInYear: number;
  daysRemaining: number;
  progressPct: number;
}

export function getAnnualCycleProgress(now = new Date()): AnnualCycleProgress {
  const year = now.getUTCFullYear();
  const startOfYear = Date.UTC(year, 0, 1);
  const startOfNextYear = Date.UTC(year + 1, 0, 1);
  const totalDaysInYear = Math.round((startOfNextYear - startOfYear) / 86_400_000);
  const elapsedMs = Math.max(0, now.getTime() - startOfYear);
  const dayOfYear = Math.min(totalDaysInYear, Math.floor(elapsedMs / 86_400_000) + 1);
  const daysRemaining = Math.max(0, totalDaysInYear - dayOfYear);
  const progressPct = Math.round((dayOfYear / totalDaysInYear) * 1000) / 10;

  return {
    year,
    dayOfYear,
    totalDaysInYear,
    daysRemaining,
    progressPct,
  };
}
