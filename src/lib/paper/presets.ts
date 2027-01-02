import { COMMODITY_YAHOO_MAP } from "@/lib/market/perps";
import { MarketType } from "@/lib/types";

export type PortfolioCategory =
  | "MULTI"
  | "TECH"
  | "AI"
  | "SP500_BONDS"
  | "BONDS"
  | "DIVIDENDS"
  | "PHARMA"
  | "GOLD"
  | "CRYPTO"
  | "COMMODITIES"
  | "CEDEARS"
  | "ARGENTINA"
  | "CUSTOM";

export type RiskProfile = "CONSERVADOR" | "MODERADO" | "AGRESIVO";

export type InvestorStrategyId =
  | "BALANCED_QUANT"
  | "BUFFETT_VALUE"
  | "MINERVINI_TREND"
  | "DALIO_ALL_WEATHER"
  | "ANTONACCI_MOMENTUM"
  | "INCOME_BONDS";

export type AssetClass = "BOND" | "ETF" | "STOCK" | "COMMODITY" | "CRYPTO";

export interface InvestorStrategyDef {
  id: InvestorStrategyId;
  label: string;
  shortLabel: string;
  guru: string;
  description: string;
  buyRule: string;
  idealFor: string;
  badgeClass: string;
}

export interface PresetPortfolioDef {
  id: string;
  name: string;
  description: string;
  category: PortfolioCategory;
  riskProfile: RiskProfile;
  investorStrategy: InvestorStrategyId;
  minCashReservePct: number;
  /** Empty array = representative balanced core across Radar assets */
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
  suggestedStrategy: InvestorStrategyId;
  symbols: string[];
  badgeClass: string;
}

export const BOND_ETFS = new Set<string>([
  "TLT",
  "IEF",
  "SHY",
  "BND",
  "LQD",
  "TIP",
  "AGG",
  "HYG",
  "SGOV",
  "BIL",
  "VCIT",
  "VCSH",
]);

export const EQUITY_ETFS = new Set<string>([
  "SPY",
  "QQQ",
  "DIA",
  "IWM",
  "SCHD",
  "VOO",
  "VTI",
  "GLD",
  "SLV",
  "IBIT",
  "VYM",
  "VIG",
  "XLV",
  "JEPI",
  "JEPQ",
  "QYLD",
  "XYLD",
]);

export const DEFAULT_GLOBAL_UNIVERSE: string[] = [
  "SPY",
  "QQQ",
  "TLT",
  "IEF",
  "GOLD",
  "AAPL",
  "MSFT",
  "NVDA",
  "KO",
  "BRK-B",
  "CL",
  "BTCUSDT",
];

export const INVESTOR_STRATEGIES: Record<InvestorStrategyId, InvestorStrategyDef> = {
  BALANCED_QUANT: {
    id: "BALANCED_QUANT",
    label: "Cuantitativa Integral",
    shortLabel: "Quant Mix",
    guru: "Multi-Factor",
    description:
      "Combina soportes causales, patrones históricos validados (2–3 años) y control de riesgo con reserva de liquidez.",
    buyRule:
      "Compra en retrocesos hacia soportes/EMA 50 o patrones con historial positivo. Nunca gasta toda la caja junta.",
    idealFor: "Inversores que buscan equilibrio entre retorno y caídas controladas.",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
  BUFFETT_VALUE: {
    id: "BUFFETT_VALUE",
    label: "Calidad & Margen de Seguridad",
    shortLabel: "Buffett",
    guru: "Warren Buffett",
    description:
      "Prioriza activos sólidos con paciencia extrema: espera descuentos reales cerca de EMA 200 o soportes multianuales.",
    buyRule:
      "Espera retrocesos desde máximos de 52 semanas hacia soportes mayores o medias largas con RSI calmo.",
    idealFor: "Horizonte de largo plazo y baja rotación en empresas líderes y dividendos.",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
  MINERVINI_TREND: {
    id: "MINERVINI_TREND",
    label: "Tendencia Etapa 2 & Pullback",
    shortLabel: "Minervini",
    guru: "Mark Minervini / O'Neil",
    description:
      "Opera líderes en tendencia alcista confirmada (precio > EMA 50 > EMA 200), evitando perseguir techos extendidos.",
    buyRule:
      "Solo entra en retrocesos ordenados hacia EMA 20/EMA 50 o rupturas de compresión con volumen.",
    idealFor: "Crecimiento en acciones tech, IA y semiconductores con disciplina de stop.",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
  DALIO_ALL_WEATHER: {
    id: "DALIO_ALL_WEATHER",
    label: "Paridad Macro All-Weather",
    shortLabel: "Dalio",
    guru: "Ray Dalio",
    description:
      "Diversifica entre acciones, bonos del Tesoro y oro/materias primas comprando con baja volatilidad y protegiendo la caja.",
    buyRule:
      "Busca entradas equilibradas en activos no correlacionados cerca de soporte o media sin euforia.",
    idealFor: "Estabilidad en cualquier ciclo económico (inflación, recesión o expansión).",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
  ANTONACCI_MOMENTUM: {
    id: "ANTONACCI_MOMENTUM",
    label: "Momentum Dual Defensivo",
    shortLabel: "Antonacci",
    guru: "Gary Antonacci",
    description:
      "Rota hacia los activos con fuerza relativa positiva de 60/252 días y vuelve a bonos o liquidez cuando pierden tendencia.",
    buyRule:
      "Compra activos con momentum positivo en pausas controladas; evita caídas prolongadas bajo EMA 200.",
    idealFor: "Combinaciones S&P 500 + Bonos del Tesoro y rotaciones tácticas.",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
  INCOME_BONDS: {
    id: "INCOME_BONDS",
    label: "Renta Fija & Bonos Defensivos",
    shortLabel: "Bonos USA",
    guru: "Gestión Institucional",
    description:
      "Optimizado para ETFs de bonos del Tesoro, corporativos IG e inflación (TIPS) con rangos de volatilidad más estrechos.",
    buyRule:
      "Acumula en soportes estructurales o bandas inferiores (Z-Score negativo) buscando rebote y preservación.",
    idealFor: "Perfiles conservadores que priorizan estabilidad y caja disponible.",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
};

export const INVESTOR_STRATEGY_LIST: InvestorStrategyDef[] = [
  INVESTOR_STRATEGIES.BALANCED_QUANT,
  INVESTOR_STRATEGIES.BUFFETT_VALUE,
  INVESTOR_STRATEGIES.MINERVINI_TREND,
  INVESTOR_STRATEGIES.DALIO_ALL_WEATHER,
  INVESTOR_STRATEGIES.ANTONACCI_MOMENTUM,
  INVESTOR_STRATEGIES.INCOME_BONDS,
];

export const CATEGORY_META: Record<
  PortfolioCategory,
  { label: string; badgeClass: string; dotClass: string }
> = {
  MULTI: {
    label: "Multi-Activo",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#1d4ed8] dark:bg-[#a1a1aa]",
  },
  TECH: {
    label: "Tecnológicas",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#1d4ed8] dark:bg-[#a1a1aa]",
  },
  AI: {
    label: "IA & Semis",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#0b0d10] dark:bg-[#f4f4f5]",
  },
  SP500_BONDS: {
    label: "S&P 500 & Bonos",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#059669] dark:bg-[#22c55e]",
  },
  BONDS: {
    label: "Bonos & Renta Fija",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#059669] dark:bg-[#22c55e]",
  },
  DIVIDENDS: {
    label: "Calidad & Dividendos",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#059669] dark:bg-[#22c55e]",
  },
  PHARMA: {
    label: "Farmacias & Salud",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#0d9488] dark:bg-[#14b8a6]",
  },
  GOLD: {
    label: "Oro & Refugio",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#b45309] dark:bg-[#d4a359]",
  },
  CRYPTO: {
    label: "Cripto 24/7",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#b45309] dark:bg-[#d4a359]",
  },
  COMMODITIES: {
    label: "Materias Primas",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#b45309] dark:bg-[#d4a359]",
  },
  CEDEARS: {
    label: "CEDEARs Argentina",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#0ea5e9] dark:bg-[#38bdf8]",
  },
  ARGENTINA: {
    label: "Acciones Argentinas",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#0ea5e9] dark:bg-[#38bdf8]",
  },
  CUSTOM: {
    label: "Personalizada",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[#1d4ed8] dark:bg-[#f4f4f5]",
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
    minCashReservePct: number;
    badgeClass: string;
  }
> = {
  CONSERVADOR: {
    label: "Conservador",
    description:
      "Spot x1 sin apalancamiento, solo compras en oportunidades defensivas con 30% de liquidez mínima.",
    maxLeverage: 1,
    allowShorts: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    minCashReservePct: 30,
    badgeClass: "border-[var(--border-subtle)] bg-[var(--positive-soft)] text-[var(--positive)]",
  },
  MODERADO: {
    label: "Moderado",
    description:
      "Spot x1 con entradas escalonadas en soportes/tendencia y reserva mínima del 20% en efectivo.",
    maxLeverage: 1,
    allowShorts: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    minCashReservePct: 20,
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]",
  },
  AGRESIVO: {
    label: "Agresivo",
    description:
      "Mayor exposición a crecimiento (tech, IA, cripto) manteniendo 15% de liquidez para aprovechar caídas.",
    maxLeverage: 1,
    allowShorts: false,
    allocationPct: 18,
    maxOpenPositions: 5,
    minCashReservePct: 15,
    badgeClass: "border-[var(--border-subtle)] bg-[var(--warning-soft)] text-[var(--warning)]",
  },
};

export const PORTFOLIO_THEMES: PortfolioThemeDef[] = [
  {
    id: "bonds",
    label: "Bonos del Tesoro & Renta Fija",
    shortDesc: "Bonos cortos, medios, largos, corporativos IG e inflación (TIPS).",
    category: "BONDS",
    suggestedRisk: "CONSERVADOR",
    suggestedStrategy: "INCOME_BONDS",
    symbols: ["SHY", "IEF", "TLT", "BND", "LQD", "TIP", "AGG"],
    badgeClass: "border-teal-500/35 bg-teal-500/10 text-teal-200",
  },
  {
    id: "dividends",
    label: "Calidad & Dividendos (Buffett)",
    shortDesc: "Empresas sólidas líderes con caja fuerte y ETF de dividendos.",
    category: "DIVIDENDS",
    suggestedRisk: "CONSERVADOR",
    suggestedStrategy: "BUFFETT_VALUE",
    symbols: ["BRK-B", "MSFT", "AAPL", "KO", "JNJ", "PG", "JPM", "V", "SCHD"],
    badgeClass: "border-lime-500/35 bg-lime-500/10 text-lime-200",
  },
  {
    id: "income_dividends",
    label: "Vivir de Dividendos (Renta Mensual)",
    shortDesc: "ETFs y empresas enfocadas en cobro mensual y trimestral de dividendos.",
    category: "DIVIDENDS",
    suggestedRisk: "CONSERVADOR",
    suggestedStrategy: "BUFFETT_VALUE",
    symbols: ["SCHD", "O", "JEPI", "JEPQ", "VYM", "MAIN", "KO", "PG"],
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
  },
  {
    id: "cedears_arg",
    label: "CEDEARs Argentina (BYMA)",
    shortDesc: "Activos 100% operables en pesos desde Argentina atados al Dólar CCL.",
    category: "CEDEARS",
    suggestedRisk: "MODERADO",
    suggestedStrategy: "BUFFETT_VALUE",
    symbols: ["SPY", "QQQ", "AAPL", "MSFT", "GOOGL", "AMZN", "NVDA", "KO", "MELI", "GLD"],
    badgeClass: "border-sky-500/35 bg-sky-500/10 text-sky-200",
  },
  {
    id: "acciones_arg",
    label: "Acciones Argentinas (Merval / ADRs)",
    shortDesc: "Energía, bancos e infraestructura local (YPF, Galicia, Pampa, Vista, Macro).",
    category: "ARGENTINA",
    suggestedRisk: "AGRESIVO",
    suggestedStrategy: "MINERVINI_TREND",
    symbols: ["YPF", "GGAL", "BMA", "PAM", "VIST", "TGS", "CEPU", "BBAR"],
    badgeClass: "border-sky-500/35 bg-sky-500/10 text-sky-200",
  },
  {
    id: "sp500",
    label: "S&P 500 & Índices USA",
    shortDesc: "Exposición core diversificada a índices accionarios estadounidenses.",
    category: "SP500_BONDS",
    suggestedRisk: "CONSERVADOR",
    suggestedStrategy: "ANTONACCI_MOMENTUM",
    symbols: ["SPY", "QQQ", "DIA", "IWM"],
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
  },
  {
    id: "tech",
    label: "Tecnológicas Big Tech",
    shortDesc: "Gigantes de software, nube, ciberseguridad y consumo digital.",
    category: "TECH",
    suggestedRisk: "MODERADO",
    suggestedStrategy: "MINERVINI_TREND",
    symbols: ["AAPL", "MSFT", "GOOGL", "AMZN", "META", "NFLX", "ORCL", "QQQ", "CRWD", "PANW"],
    badgeClass: "border-blue-500/35 bg-blue-500/10 text-blue-200",
  },
  {
    id: "ai",
    label: "IA & Semiconductores",
    shortDesc: "GPUs, memoria HBM, fundición, robótica y software de IA.",
    category: "AI",
    suggestedRisk: "AGRESIVO",
    suggestedStrategy: "MINERVINI_TREND",
    symbols: ["NVDA", "AMD", "AVGO", "TSM", "ASML", "ARM", "MU", "PLTR", "SMCI", "TSLA"],
    badgeClass: "border-violet-500/35 bg-violet-500/10 text-violet-200",
  },
  {
    id: "gold",
    label: "Oro, Plata & Refugio",
    shortDesc: "Metales preciosos e indexados a inflación frente a incertidumbre macro.",
    category: "GOLD",
    suggestedRisk: "CONSERVADOR",
    suggestedStrategy: "DALIO_ALL_WEATHER",
    symbols: ["GOLD", "SILVER", "COPPER", "TIP"],
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-200",
  },
  {
    id: "commodities",
    label: "Energía & Materias Primas",
    shortDesc: "Petróleo Brent/WTI, gas natural y metales globales.",
    category: "COMMODITIES",
    suggestedRisk: "MODERADO",
    suggestedStrategy: "DALIO_ALL_WEATHER",
    symbols: ["BRENTOIL", "CL", "NATGAS", "GOLD", "SILVER", "COPPER"],
    badgeClass: "border-yellow-500/35 bg-yellow-500/10 text-yellow-200",
  },
  {
    id: "pharma",
    label: "Farmacias, Salud & Biotech",
    shortDesc: "Líderes farmacéuticos y biotecnología (LLY, NVO, ABBV, UNH, MRNA, PFE).",
    category: "PHARMA",
    suggestedRisk: "MODERADO",
    suggestedStrategy: "BUFFETT_VALUE",
    symbols: ["LLY", "NVO", "ABBV", "UNH", "JNJ", "MRK", "PFE", "MRNA", "AMGN", "GILD"],
    badgeClass: "border-teal-500/35 bg-teal-500/10 text-teal-200",
  },
  {
    id: "consumer_finance",
    label: "Consumo, Retail & Finanzas",
    shortDesc: "Marcas globales y bancos líderes (WMT, COST, MCD, DIS, NKE, MA, BAC).",
    category: "DIVIDENDS",
    suggestedRisk: "CONSERVADOR",
    suggestedStrategy: "BUFFETT_VALUE",
    symbols: ["WMT", "COST", "MCD", "DIS", "NKE", "PEP", "HD", "MA", "BAC", "GS"],
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
  },
  {
    id: "crypto",
    label: "Cripto Líderes 24/7",
    shortDesc: "BTC, ETH y altcoins líquidas con análisis de soportes y patrones.",
    category: "CRYPTO",
    suggestedRisk: "AGRESIVO",
    suggestedStrategy: "BALANCED_QUANT",
    symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "LINKUSDT", "AVAXUSDT", "AAVEUSDT"],
    badgeClass: "border-orange-500/35 bg-orange-500/10 text-orange-200",
  },
];

export const PRESET_PORTFOLIOS: PresetPortfolioDef[] = [
  {
    id: "preset-argentina-acciones",
    name: "Acciones Argentinas (Merval / ADRs)",
    description:
      "Empresas líderes de Argentina (YPF, Galicia, Macro, Pampa Energía, Vista, TGS, Central Puerto, BBVA) buscando oportunidades de compra con riesgo controlado.",
    category: "ARGENTINA",
    riskProfile: "AGRESIVO",
    investorStrategy: "MINERVINI_TREND",
    minCashReservePct: 15,
    symbols: ["YPF", "GGAL", "BMA", "PAM", "VIST", "TGS", "CEPU", "BBAR"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 8,
    initialBalance: 10000,
  },
  {
    id: "preset-cedears-conservador",
    name: "CEDEARs Argentina · Conservadora",
    description:
      "100% operable en pesos desde Argentina (SPY, KO, PG, JNJ, BRK-B, GLD, DIA). Busca cubrirte del dólar, ganarle a la inflación y sumar dividendos en USD.",
    category: "CEDEARS",
    riskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 20,
    symbols: ["SPY", "KO", "PG", "JNJ", "BRK-B", "GLD", "DIA"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 7,
    initialBalance: 10000,
  },
  {
    id: "preset-cedears-crecimiento",
    name: "CEDEARs Argentina · Crecimiento Tech & IA",
    description:
      "100% operable en pesos vía BYMA (QQQ, MSFT, AAPL, GOOGL, AMZN, META, NVDA, MELI). Busca el mayor rendimiento real en dólares y pesos.",
    category: "CEDEARS",
    riskProfile: "MODERADO",
    investorStrategy: "MINERVINI_TREND",
    minCashReservePct: 15,
    symbols: ["QQQ", "MSFT", "AAPL", "GOOGL", "AMZN", "META", "NVDA", "MELI"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 8,
    initialBalance: 10000,
  },
  {
    id: "preset-bonds",
    name: "Renta Fija & Bonos USA",
    description:
      "Cartera conservadora en ETFs de bonos del Tesoro (corto, medio, largo), corporativos IG y TIPS. Acumula solo en soporte y preserva liquidez.",
    category: "BONDS",
    riskProfile: "CONSERVADOR",
    investorStrategy: "INCOME_BONDS",
    minCashReservePct: 25,
    symbols: ["SHY", "IEF", "TLT", "BND", "LQD", "TIP", "AGG"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-buffett-quality",
    name: "Calidad & Dividendos (Estilo Buffett)",
    description:
      "Empresas sólidas de flujo predecible y dividendos (BRK-B, KO, JNJ, PG, JPM, MSFT, V, SCHD) esperando margen de seguridad real.",
    category: "DIVIDENDS",
    riskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 25,
    symbols: ["BRK-B", "MSFT", "AAPL", "KO", "JNJ", "PG", "JPM", "V", "SCHD"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-balanced-6040",
    name: "Balanceada 60/40 Defensiva",
    description:
      "Clásica cartera institucional combinando índices USA (SPY/QQQ), bonos del Tesoro (TLT/IEF/BND) y oro como refugio macro.",
    category: "SP500_BONDS",
    riskProfile: "CONSERVADOR",
    investorStrategy: "DALIO_ALL_WEATHER",
    minCashReservePct: 25,
    symbols: ["SPY", "QQQ", "TLT", "IEF", "BND", "GOLD"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-sp500-bonds",
    name: "S&P 500 & Rotación a Bonos",
    description:
      "Inspirada en Gary Antonacci: invierte en SPY/QQQ cuando tienen momentum positivo y se protege en bonos (TLT/IEF/SHY/BND) o efectivo.",
    category: "SP500_BONDS",
    riskProfile: "CONSERVADOR",
    investorStrategy: "ANTONACCI_MOMENTUM",
    minCashReservePct: 25,
    symbols: ["SPY", "QQQ", "TLT", "IEF", "SHY", "BND"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 18,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "preset-sp500-pure",
    name: "S&P 500 & Índices USA",
    description:
      "Exposición pura a los principales índices de Estados Unidos (SPY, QQQ, DIA, IWM) sin bonos ni oro mezclados.",
    category: "SP500_BONDS",
    riskProfile: "MODERADO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 15,
    symbols: ["SPY", "QQQ", "DIA", "IWM"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 20,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "preset-dividend-income",
    name: "Vivir de Dividendos (Renta Pasiva)",
    description:
      "Canasta equilibrada de ETFs y empresas con pago mensual y trimestral (SCHD, O, JEPI, VYM, KO, PG, JNJ, MAIN).",
    category: "DIVIDENDS",
    riskProfile: "CONSERVADOR",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 15,
    symbols: ["SCHD", "O", "JEPI", "VYM", "KO", "PG", "JNJ", "MAIN"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 8,
    initialBalance: 10000,
  },
  {
    id: "preset-all-weather",
    name: "All-Weather Macro (Estilo Dalio)",
    description:
      "Diversificación institucional clásica entre índices USA (SPY/QQQ), bonos del Tesoro (TLT/IEF/TIP) y oro como refugio macro.",
    category: "MULTI",
    riskProfile: "CONSERVADOR",
    investorStrategy: "DALIO_ALL_WEATHER",
    minCashReservePct: 25,
    symbols: ["SPY", "QQQ", "TLT", "IEF", "GOLD", "TIP"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-gold",
    name: "Oro, Plata & Refugio",
    description:
      "Preservación de valor frente a inflación y volatilidad macro con metales preciosos y bonos protegidos (TIPS/SHY).",
    category: "GOLD",
    riskProfile: "CONSERVADOR",
    investorStrategy: "DALIO_ALL_WEATHER",
    minCashReservePct: 25,
    symbols: ["GOLD", "SILVER", "COPPER", "TLT", "TIP", "SHY"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 18,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "preset-tech",
    name: "Tecnológicas Big Tech",
    description:
      "Líderes tecnológicos de EE.UU. y ciberseguridad con entradas disciplinadas en retrocesos hacia EMA 20/50 o soporte.",
    category: "TECH",
    riskProfile: "MODERADO",
    investorStrategy: "MINERVINI_TREND",
    minCashReservePct: 20,
    symbols: ["AAPL", "MSFT", "GOOGL", "AMZN", "META", "NFLX", "ORCL", "QQQ", "CRWD", "PANW"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-commodities",
    name: "Energía & Materias Primas",
    description:
      "Oportunidades tácticas en petróleo Brent/WTI, gas natural, oro, plata y cobre evitando comprar en euforia.",
    category: "COMMODITIES",
    riskProfile: "MODERADO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 20,
    symbols: ["GOLD", "SILVER", "BRENTOIL", "CL", "COPPER", "NATGAS"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 18,
    maxOpenPositions: 4,
    initialBalance: 10000,
  },
  {
    id: "default",
    name: "Multi-Activo Global",
    description:
      "Selección balanceada global (acciones, bonos, oro, energía y crypto) gestionada por oportunidades validadas.",
    category: "MULTI",
    riskProfile: "MODERADO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 25,
    symbols: [],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-ai",
    name: "IA & Semiconductores (Minervini)",
    description:
      "Foco de alto crecimiento en GPUs, memoria, fundición e IA buscando pullbacks ordenados en Etapa 2 sin perseguir techos.",
    category: "AI",
    riskProfile: "AGRESIVO",
    investorStrategy: "MINERVINI_TREND",
    minCashReservePct: 15,
    symbols: ["NVDA", "AMD", "AVGO", "TSM", "ASML", "ARM", "MU", "PLTR", "SMCI", "TSLA"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 18,
    maxOpenPositions: 5,
    initialBalance: 10000,
  },
  {
    id: "preset-pharma",
    name: "Farmacéuticas, Salud & Biotech",
    description:
      "Gigantes de la salud y biotecnología (Eli Lilly, Novo Nordisk, AbbVie, UnitedHealth, J&J, Merck, Pfizer, Moderna, Amgen, Gilead) buscando oportunidades reales.",
    category: "PHARMA",
    riskProfile: "MODERADO",
    investorStrategy: "BUFFETT_VALUE",
    minCashReservePct: 20,
    symbols: ["LLY", "NVO", "ABBV", "UNH", "JNJ", "MRK", "PFE", "MRNA", "AMGN", "GILD"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
    maxOpenPositions: 7,
    initialBalance: 10000,
  },
  {
    id: "preset-crypto",
    name: "Cripto Líderes 24/7",
    description:
      "Principales criptomonedas analizadas con soportes, resistencias y patrones históricos para no comprar en picos.",
    category: "CRYPTO",
    riskProfile: "AGRESIVO",
    investorStrategy: "BALANCED_QUANT",
    minCashReservePct: 20,
    symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "LINKUSDT", "AVAXUSDT", "AAVEUSDT"],
    allowShorts: false,
    maxLeverage: 1,
    autoLeverage: false,
    allocationPct: 16,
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

export function classifyAssetType(symbol: string, market?: MarketType): AssetClass {
  const clean = symbol.trim().toUpperCase();
  const m = market ?? inferSymbolMarket(clean);
  if (m === "COMMODITIES" || COMMODITY_YAHOO_MAP[clean]) return "COMMODITY";
  if (m === "CRYPTO" || clean.endsWith("USDT") || clean.endsWith("BUSD") || clean.endsWith("USDC")) {
    return "CRYPTO";
  }
  if (BOND_ETFS.has(clean)) return "BOND";
  if (EQUITY_ETFS.has(clean)) return "ETF";
  return "STOCK";
}

export function getStrategyMeta(id: string | undefined): InvestorStrategyDef {
  if (id && id in INVESTOR_STRATEGIES) {
    return INVESTOR_STRATEGIES[id as InvestorStrategyId];
  }
  return INVESTOR_STRATEGIES.BALANCED_QUANT;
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

export const LIVE_START_YEAR = 2027;

/**
 * Returns the 3 calendar years shown in annual replay & hub cards.
 * - While < 2027 (i.e. 2026): [2026, 2025, 2024] (2026 is Year-To-Date)
 * - From 2027+: [anchorYear - 1, anchorYear - 2, anchorYear - 3] (e.g. [2026, 2025, 2024] in 2027)
 */
export function getAnnualReplayYears(
  latestCandleTimeSec?: number,
  now = new Date(),
): number[] {
  const nowYear = now.getUTCFullYear();
  const anchorYear =
    latestCandleTimeSec && Number.isFinite(latestCandleTimeSec)
      ? Math.min(nowYear, new Date(latestCandleTimeSec * 1000).getUTCFullYear())
      : nowYear;
  if (anchorYear < LIVE_START_YEAR) {
    return [anchorYear, anchorYear - 1, anchorYear - 2];
  }
  return [anchorYear - 1, anchorYear - 2, anchorYear - 3];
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

export interface CatalogAssetItem {
  symbol: string;
  name: string;
}

export interface CatalogSectorGroup {
  sector: string;
  items: CatalogAssetItem[];
}

export const EXPANDED_ASSET_CATALOG: CatalogSectorGroup[] = [
  {
    sector: "Salud & Farma",
    items: [
      { symbol: "MRNA", name: "Moderna" },
      { symbol: "LLY", name: "Eli Lilly" },
      { symbol: "NVO", name: "Novo Nordisk" },
      { symbol: "PFE", name: "Pfizer" },
      { symbol: "ABBV", name: "AbbVie" },
      { symbol: "UNH", name: "UnitedHealth" },
      { symbol: "JNJ", name: "Johnson & Johnson" },
      { symbol: "MRK", name: "Merck" },
      { symbol: "AMGN", name: "Amgen" },
      { symbol: "GILD", name: "Gilead Sciences" },
      { symbol: "BMY", name: "Bristol-Myers Squibb" },
      { symbol: "AZN", name: "AstraZeneca" },
      { symbol: "ISRG", name: "Intuitive Surgical" },
      { symbol: "TMO", name: "Thermo Fisher" },
      { symbol: "VRTX", name: "Vertex Pharma" },
      { symbol: "XLV", name: "ETF Salud USA" },
    ],
  },
  {
    sector: "Tech & IA",
    items: [
      { symbol: "NVDA", name: "NVIDIA" },
      { symbol: "AAPL", name: "Apple" },
      { symbol: "MSFT", name: "Microsoft" },
      { symbol: "GOOGL", name: "Alphabet (Google)" },
      { symbol: "AMZN", name: "Amazon" },
      { symbol: "META", name: "Meta Platforms" },
      { symbol: "AMD", name: "AMD" },
      { symbol: "AVGO", name: "Broadcom" },
      { symbol: "TSM", name: "TSMC" },
      { symbol: "ASML", name: "ASML" },
      { symbol: "MU", name: "Micron" },
      { symbol: "PLTR", name: "Palantir" },
      { symbol: "ARM", name: "Arm Holdings" },
      { symbol: "NFLX", name: "Netflix" },
      { symbol: "ORCL", name: "Oracle" },
      { symbol: "CRM", name: "Salesforce" },
      { symbol: "ADBE", name: "Adobe" },
      { symbol: "INTC", name: "Intel" },
      { symbol: "QCOM", name: "Qualcomm" },
      { symbol: "TXN", name: "Texas Instruments" },
      { symbol: "CRWD", name: "CrowdStrike" },
      { symbol: "PANW", name: "Palo Alto Networks" },
      { symbol: "UBER", name: "Uber" },
      { symbol: "SPOT", name: "Spotify" },
      { symbol: "SHOP", name: "Shopify" },
      { symbol: "BABA", name: "Alibaba" },
      { symbol: "TSLA", name: "Tesla" },
      { symbol: "MELI", name: "MercadoLibre" },
    ],
  },
  {
    sector: "Consumo & Finanzas",
    items: [
      { symbol: "BRK-B", name: "Berkshire Hathaway" },
      { symbol: "KO", name: "Coca-Cola" },
      { symbol: "PEP", name: "PepsiCo" },
      { symbol: "PG", name: "Procter & Gamble" },
      { symbol: "WMT", name: "Walmart" },
      { symbol: "COST", name: "Costco" },
      { symbol: "MCD", name: "McDonald's" },
      { symbol: "SBUX", name: "Starbucks" },
      { symbol: "NKE", name: "Nike" },
      { symbol: "DIS", name: "Disney" },
      { symbol: "HD", name: "Home Depot" },
      { symbol: "JPM", name: "JPMorgan Chase" },
      { symbol: "V", name: "Visa" },
      { symbol: "MA", name: "Mastercard" },
      { symbol: "BAC", name: "Bank of America" },
      { symbol: "GS", name: "Goldman Sachs" },
      { symbol: "C", name: "Citigroup" },
      { symbol: "PYPL", name: "PayPal" },
      { symbol: "NU", name: "Nu Holdings" },
    ],
  },
  {
    sector: "Energía & Industria",
    items: [
      { symbol: "XOM", name: "ExxonMobil" },
      { symbol: "CVX", name: "Chevron" },
      { symbol: "PBR", name: "Petrobras" },
      { symbol: "CAT", name: "Caterpillar" },
      { symbol: "BA", name: "Boeing" },
      { symbol: "LMT", name: "Lockheed Martin" },
      { symbol: "GE", name: "GE Aerospace" },
      { symbol: "GOLD", name: "Oro" },
      { symbol: "SILVER", name: "Plata" },
      { symbol: "COPPER", name: "Cobre" },
    ],
  },
  {
    sector: "Argentina (BYMA)",
    items: [
      { symbol: "YPF", name: "YPF" },
      { symbol: "GGAL", name: "Grupo Galicia" },
      { symbol: "BMA", name: "Banco Macro" },
      { symbol: "PAM", name: "Pampa Energía" },
      { symbol: "VIST", name: "Vista Energy" },
      { symbol: "TGS", name: "Transportadora Gas Sur" },
      { symbol: "CEPU", name: "Central Puerto" },
      { symbol: "BBAR", name: "BBVA Argentina" },
      { symbol: "GLOB", name: "Globant" },
      { symbol: "LOMA", name: "Loma Negra" },
      { symbol: "CRESY", name: "Cresud" },
      { symbol: "IRS", name: "IRSA" },
      { symbol: "EDN", name: "Edenor" },
      { symbol: "SUPV", name: "Supervielle" },
    ],
  },
  {
    sector: "ETFs & Bonos",
    items: [
      { symbol: "SPY", name: "S&P 500" },
      { symbol: "QQQ", name: "Nasdaq 100" },
      { symbol: "DIA", name: "Dow Jones" },
      { symbol: "IWM", name: "Russell 2000" },
      { symbol: "SCHD", name: "Dividendos USA" },
      { symbol: "VYM", name: "Vanguard High Div" },
      { symbol: "JEPI", name: "JPMorgan Income" },
      { symbol: "O", name: "Realty Income" },
      { symbol: "GLD", name: "ETF Oro" },
      { symbol: "IBIT", name: "ETF Bitcoin" },
      { symbol: "TLT", name: "Bonos Tesoro 20A+" },
      { symbol: "IEF", name: "Bonos Tesoro 7-10A" },
      { symbol: "SHY", name: "Bonos Tesoro 1-3A" },
      { symbol: "BND", name: "Bonos Total USA" },
      { symbol: "LQD", name: "Bonos Corporativos IG" },
      { symbol: "TIP", name: "Bonos Inflación TIPS" },
    ],
  },
  {
    sector: "Cripto",
    items: [
      { symbol: "BTCUSDT", name: "Bitcoin" },
      { symbol: "ETHUSDT", name: "Ethereum" },
      { symbol: "SOLUSDT", name: "Solana" },
      { symbol: "BNBUSDT", name: "BNB" },
      { symbol: "LINKUSDT", name: "Chainlink" },
      { symbol: "AVAXUSDT", name: "Avalanche" },
      { symbol: "AAVEUSDT", name: "Aave" },
    ],
  },
];
