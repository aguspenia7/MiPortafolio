import { AssetClass, classifyAssetType } from "@/lib/paper/presets";
import { MarketType } from "@/lib/types";

export type QualityTier = "A+" | "A" | "B";

export interface AssetFundamentalProfile {
  symbol: string;
  companyName: string;
  sector: string;
  assetClass: AssetClass;
  qualityTier: QualityTier;
  /** Structural conviction bonus used to rank dips in high-moat leaders ahead of weaker names */
  qualityBonus: number;
  /** Historical drawdown range from 52w high where accumulation becomes compelling */
  idealDipMinPct: number;
  idealDipMaxPct: number;
  /** Concise Spanish explanation of what the business/asset does and what it can compound into */
  capabilitySummary: string;
}

const KNOWN_PROFILES: Record<string, Omit<AssetFundamentalProfile, "symbol">> = {
  // --- IA & Semiconductores ---
  NVDA: {
    companyName: "NVIDIA",
    sector: "IA & Semiconductores",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 12,
    idealDipMinPct: 12,
    idealDipMaxPct: 30,
    capabilitySummary:
      "Líder global en GPUs e infraestructura de IA con ecosistema CUDA y márgenes líderes. Correcciones de 15%–30% suelen ser oportunidades excepcionales para acumular y mantener.",
  },
  AVGO: {
    companyName: "Broadcom",
    sector: "IA & Semiconductores",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 10,
    idealDipMaxPct: 24,
    capabilitySummary:
      "Chips custom de IA, redes de data centers y software empresarial (VMware) con enorme generación de caja y dividendos crecientes.",
  },
  TSM: {
    companyName: "TSMC",
    sector: "IA & Semiconductores",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 11,
    idealDipMaxPct: 25,
    capabilitySummary:
      "Fabrica los chips más avanzados del planeta para NVIDIA, Apple y AMD. Monopolio tecnológico clave en la expansión de IA global.",
  },
  ASML: {
    companyName: "ASML Holding",
    sector: "IA & Semiconductores",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 12,
    idealDipMaxPct: 28,
    capabilitySummary:
      "Único proveedor mundial de máquinas de litografía EUV. Foso competitivo irreemplazable ideal para aprovechar caídas cíclicas.",
  },
  AMD: {
    companyName: "AMD",
    sector: "IA & Semiconductores",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 16,
    idealDipMaxPct: 34,
    capabilitySummary:
      "Segundo jugador clave en CPUs de servidores y aceleradores de IA. Mayor volatilidad: conviene exigir descuentos más amplios que en líderes.",
  },
  ARM: {
    companyName: "Arm Holdings",
    sector: "IA & Semiconductores",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 15,
    idealDipMaxPct: 32,
    capabilitySummary:
      "Arquitectura eficiente presente en casi todos los smartphones y creciendo fuerte en servidores de IA por licencias y regalías.",
  },
  MU: {
    companyName: "Micron Technology",
    sector: "Memoria & IA",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 16,
    idealDipMaxPct: 35,
    capabilitySummary:
      "Actor central en memoria HBM para centros de datos de IA. Muy cíclica: brilla cuando se acumula en retrocesos fuertes.",
  },
  PLTR: {
    companyName: "Palantir",
    sector: "Software IA",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 16,
    idealDipMaxPct: 35,
    capabilitySummary:
      "Plataforma de IA operativa para gobiernos y grandes empresas con fuerte expansión de contratos y márgenes.",
  },
  SMCI: {
    companyName: "Super Micro",
    sector: "Servidores IA",
    assetClass: "STOCK",
    qualityTier: "B",
    qualityBonus: 0,
    idealDipMinPct: 22,
    idealDipMaxPct: 42,
    capabilitySummary:
      "Integrador de servidores para IA de alta volatilidad. Solo considerar ante correcciones profundas y confirmando estabilización.",
  },
  TSLA: {
    companyName: "Tesla",
    sector: "Movilidad & Robótica",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 18,
    idealDipMaxPct: 36,
    capabilitySummary:
      "Líder en vehículos eléctricos, almacenamiento energético y conducción autónoma/robótica. Alterna grandes caídas con fuertes rallys.",
  },

  // --- Big Tech & Calidad ---
  MSFT: {
    companyName: "Microsoft",
    sector: "Tecnología & Nube",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 12,
    idealDipMinPct: 8,
    idealDipMaxPct: 20,
    capabilitySummary:
      "Azure, Office 365 e IA empresarial con ingresos recurrentes altísimos. Cualquier retroceso de 10%–18% es históricamente una gran zona de compra.",
  },
  AAPL: {
    companyName: "Apple",
    sector: "Tecnología & Consumo",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 11,
    idealDipMinPct: 8,
    idealDipMaxPct: 20,
    capabilitySummary:
      "Ecosistema masivo de dispositivos y servicios de alto margen, recompras constantes y balance blindado.",
  },
  GOOGL: {
    companyName: "Alphabet (Google)",
    sector: "Tecnología & IA",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 11,
    idealDipMinPct: 9,
    idealDipMaxPct: 22,
    capabilitySummary:
      "Búsqueda, YouTube, Google Cloud y modelos Gemini con flujo de caja enorme. Excelente para acumular en caídas moderadas.",
  },
  AMZN: {
    companyName: "Amazon",
    sector: "Nube & E-Commerce",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 11,
    idealDipMinPct: 10,
    idealDipMaxPct: 24,
    capabilitySummary:
      "AWS (líder en nube), publicidad digital de alto margen y dominio logístico global con enorme capacidad de reinversión.",
  },
  META: {
    companyName: "Meta Platforms",
    sector: "Publicidad & IA",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 12,
    idealDipMaxPct: 26,
    capabilitySummary:
      "Más de 3 mil millones de usuarios diarios en Instagram, WhatsApp y Facebook monetizados con IA publicitaria líder.",
  },
  NFLX: {
    companyName: "Netflix",
    sector: "Streaming & Medios",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 7,
    idealDipMinPct: 12,
    idealDipMaxPct: 26,
    capabilitySummary:
      "Líder rentable en streaming global con escala inigualable, planes con anuncios y fuerte generación de caja libre.",
  },
  ORCL: {
    companyName: "Oracle",
    sector: "Nube & Bases de Datos",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 7,
    idealDipMinPct: 10,
    idealDipMaxPct: 24,
    capabilitySummary:
      "Infraestructura de bases de datos críticas y nube OCI en fuerte crecimiento por contratos de entrenamiento de IA.",
  },
  CRWD: {
    companyName: "CrowdStrike",
    sector: "Ciberseguridad",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 14,
    idealDipMaxPct: 30,
    capabilitySummary:
      "Referente en ciberseguridad basada en nube e IA con altísima retención de clientes corporativos.",
  },
  PANW: {
    companyName: "Palo Alto Networks",
    sector: "Ciberseguridad",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 12,
    idealDipMaxPct: 26,
    capabilitySummary:
      "Plataforma integral de seguridad corporativa de red y nube con flujos recurrentes estables.",
  },
  "BRK-B": {
    companyName: "Berkshire Hathaway",
    sector: "Conglomerado & Seguros",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 11,
    idealDipMinPct: 7,
    idealDipMaxPct: 17,
    capabilitySummary:
      "Fortaleza financiera creada por Warren Buffett: seguros, energía, ferrocarriles y gigantesca reserva de efectivo.",
  },
  KO: {
    companyName: "Coca-Cola",
    sector: "Consumo Defensivo",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 9,
    idealDipMinPct: 6,
    idealDipMaxPct: 15,
    capabilitySummary:
      "Marca global con poder de fijación de precios y más de 60 años aumentando dividendos de manera ininterrumpida.",
  },
  JNJ: {
    companyName: "Johnson & Johnson",
    sector: "Salud",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 7,
    idealDipMinPct: 7,
    idealDipMaxPct: 16,
    capabilitySummary:
      "Farmacéutica y tecnología médica defensiva con balance AAA y dividendos estables en cualquier ciclo económico.",
  },
  PG: {
    companyName: "Procter & Gamble",
    sector: "Consumo Defensivo",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 9,
    idealDipMinPct: 6,
    idealDipMaxPct: 15,
    capabilitySummary:
      "Portafolio de marcas esenciales de altísima estabilidad y dividendos crecientes para proteger la cartera.",
  },
  JPM: {
    companyName: "JPMorgan Chase",
    sector: "Finanzas & Banca",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 8,
    idealDipMaxPct: 19,
    capabilitySummary:
      "El banco líder de Estados Unidos por solidez de capital, rentabilidad y diversificación en banca e inversión.",
  },
  V: {
    companyName: "Visa",
    sector: "Pagos Globales",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 11,
    idealDipMinPct: 7,
    idealDipMaxPct: 18,
    capabilitySummary:
      "Red global de pagos digitales con márgenes excepcionales que crece junto al consumo y la inflación mundial.",
  },

  // --- ETFs de Índices & Dividendos ---
  SPY: {
    companyName: "S&P 500 ETF",
    sector: "Índice USA",
    assetClass: "ETF",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 6,
    idealDipMaxPct: 16,
    capabilitySummary:
      "Las 500 mayores empresas de EE.UU. en un solo activo. Base ideal para acumular en cada corrección y mantener a largo plazo.",
  },
  QQQ: {
    companyName: "Nasdaq-100 ETF",
    sector: "Índice Tech USA",
    assetClass: "ETF",
    qualityTier: "A+",
    qualityBonus: 10,
    idealDipMinPct: 8,
    idealDipMaxPct: 20,
    capabilitySummary:
      "Concentra las 100 mayores tecnológicas y de crecimiento de Nasdaq. Historial extraordinario al acumular en retrocesos.",
  },
  DIA: {
    companyName: "Dow Jones ETF",
    sector: "Índice Industrial USA",
    assetClass: "ETF",
    qualityTier: "A",
    qualityBonus: 7,
    idealDipMinPct: 6,
    idealDipMaxPct: 15,
    capabilitySummary:
      "30 empresas industriales y blue chips consolidadas de Estados Unidos con menor volatilidad que Nasdaq.",
  },
  IWM: {
    companyName: "Russell 2000 ETF",
    sector: "Small Caps USA",
    assetClass: "ETF",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 10,
    idealDipMaxPct: 22,
    capabilitySummary:
      "Empresas pequeñas y medianas americanas con alto potencial en ciclos de baja de tasas y expansión doméstica.",
  },
  SCHD: {
    companyName: "Schwab Dividend ETF",
    sector: "Dividendos USA",
    assetClass: "ETF",
    qualityTier: "A+",
    qualityBonus: 9,
    idealDipMinPct: 6,
    idealDipMaxPct: 15,
    capabilitySummary:
      "Selección de 100 empresas americanas de alta calidad financiera y dividendos crecientes sostenibles.",
  },

  // --- Bonos del Tesoro & Renta Fija ---
  SHY: {
    companyName: "Bonos Tesoro 1–3 Años",
    sector: "Renta Fija Corta",
    assetClass: "BOND",
    qualityTier: "A+",
    qualityBonus: 8,
    idealDipMinPct: 1.5,
    idealDipMaxPct: 4,
    capabilitySummary:
      "Refugio de muy baja volatilidad respaldado por el Tesoro USA. Sirve para preservar capital y rotar hacia acciones cuando hay grandes caídas.",
  },
  IEF: {
    companyName: "Bonos Tesoro 7–10 Años",
    sector: "Renta Fija Media",
    assetClass: "BOND",
    qualityTier: "A+",
    qualityBonus: 8,
    idealDipMinPct: 4,
    idealDipMaxPct: 10,
    capabilitySummary:
      "Equilibrio entre rendimiento y protección macro cuando bajan las tasas de interés o cae el mercado accionario.",
  },
  TLT: {
    companyName: "Bonos Tesoro 20+ Años",
    sector: "Renta Fija Larga",
    assetClass: "BOND",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 6,
    idealDipMaxPct: 16,
    capabilitySummary:
      "Alta sensibilidad a la baja de tasas: paga renta y actúa como cobertura potente ante recesiones, pero conviene entrar en soporte.",
  },
  BND: {
    companyName: "Vanguard Total Bond",
    sector: "Renta Fija Diversificada",
    assetClass: "BOND",
    qualityTier: "A+",
    qualityBonus: 8,
    idealDipMinPct: 3,
    idealDipMaxPct: 8,
    capabilitySummary:
      "Canasta amplia de bonos del Tesoro y grado de inversión USA con volatilidad controlada y pago mensual.",
  },
  LQD: {
    companyName: "Bonos Corporativos IG",
    sector: "Renta Fija Corporativa",
    assetClass: "BOND",
    qualityTier: "A",
    qualityBonus: 7,
    idealDipMinPct: 4,
    idealDipMaxPct: 10,
    capabilitySummary:
      "Deuda de empresas sólidas con grado de inversión: mayor tasa que el Tesoro con riesgo moderado.",
  },
  TIP: {
    companyName: "Bonos Protegidos Inflación",
    sector: "TIPS USA",
    assetClass: "BOND",
    qualityTier: "A+",
    qualityBonus: 8,
    idealDipMinPct: 3,
    idealDipMaxPct: 8,
    capabilitySummary:
      "Bonos del Tesoro indexados a la inflación de EE.UU., ideales para proteger poder adquisitivo.",
  },
  AGG: {
    companyName: "iShares Core US Bond",
    sector: "Renta Fija Diversificada",
    assetClass: "BOND",
    qualityTier: "A+",
    qualityBonus: 8,
    idealDipMinPct: 3,
    idealDipMaxPct: 8,
    capabilitySummary:
      "Referencia institucional de renta fija americana para estabilizar carteras conservadoras y 60/40.",
  },

  // --- Materias Primas & Refugio ---
  GOLD: {
    companyName: "Oro",
    sector: "Refugio & Metales",
    assetClass: "COMMODITY",
    qualityTier: "A+",
    qualityBonus: 9,
    idealDipMinPct: 5,
    idealDipMaxPct: 14,
    capabilitySummary:
      "Reserva de valor histórica frente a inflación, devaluación monetaria y tensiones geopolíticas.",
  },
  SILVER: {
    companyName: "Plata",
    sector: "Metales Preciosos e Ind.",
    assetClass: "COMMODITY",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 9,
    idealDipMaxPct: 22,
    capabilitySummary:
      "Combina rol de refugio con demanda industrial (paneles solares, electrónica), amplificando los ciclos del oro.",
  },
  COPPER: {
    companyName: "Cobre",
    sector: "Metales Industriales",
    assetClass: "COMMODITY",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 9,
    idealDipMaxPct: 20,
    capabilitySummary:
      "Insumo crítico para electrificación, redes eléctricas y data centers de IA.",
  },
  CL: {
    companyName: "Petróleo WTI",
    sector: "Energía",
    assetClass: "COMMODITY",
    qualityTier: "B",
    qualityBonus: 2,
    idealDipMinPct: 12,
    idealDipMaxPct: 25,
    capabilitySummary:
      "Activo cíclico de energía útil como cobertura ante shocks inflacionarios de oferta.",
  },
  BRENTOIL: {
    companyName: "Petróleo Brent",
    sector: "Energía",
    assetClass: "COMMODITY",
    qualityTier: "B",
    qualityBonus: 2,
    idealDipMinPct: 12,
    idealDipMaxPct: 25,
    capabilitySummary:
      "Referencia global del crudo; conviene entrar solo en pisos de ciclo o correcciones amplias.",
  },
  NATGAS: {
    companyName: "Gas Natural",
    sector: "Energía",
    assetClass: "COMMODITY",
    qualityTier: "B",
    qualityBonus: 0,
    idealDipMinPct: 18,
    idealDipMaxPct: 38,
    capabilitySummary:
      "Commodity de muy alta volatilidad estacional; solo compras pacientes en soportes profundos.",
  },

  // --- Cripto Líderes ---
  BTCUSDT: {
    companyName: "Bitcoin",
    sector: "Cripto Activos",
    assetClass: "CRYPTO",
    qualityTier: "A+",
    qualityBonus: 9,
    idealDipMinPct: 14,
    idealDipMaxPct: 32,
    capabilitySummary:
      "Principal reserva digital con oferta limitada y adopción institucional ETF. Las caídas de 15%–30% históricamente premian al inversor paciente.",
  },
  ETHUSDT: {
    companyName: "Ethereum",
    sector: "Cripto Activos",
    assetClass: "CRYPTO",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 16,
    idealDipMaxPct: 36,
    capabilitySummary:
      "Red líder de contratos inteligentes, DeFi y tokenización de activos del mundo real.",
  },
  SOLUSDT: {
    companyName: "Solana",
    sector: "Cripto Activos",
    assetClass: "CRYPTO",
    qualityTier: "A",
    qualityBonus: 5,
    idealDipMinPct: 18,
    idealDipMaxPct: 38,
    capabilitySummary:
      "Blockchain de alta velocidad y bajo costo con gran tracción de usuarios y ecosistema en expansión.",
  },
  BNBUSDT: {
    companyName: "BNB",
    sector: "Cripto Activos",
    assetClass: "CRYPTO",
    qualityTier: "A",
    qualityBonus: 4,
    idealDipMinPct: 14,
    idealDipMaxPct: 30,
    capabilitySummary:
      "Token nativo del ecosistema Binance y BNB Chain con mecanismo de quema periódica.",
  },
};

export function getAssetProfile(
  symbol: string,
  market?: MarketType,
): AssetFundamentalProfile {
  const clean = symbol.trim().toUpperCase();
  const known = KNOWN_PROFILES[clean];
  if (known) {
    return { symbol: clean, ...known };
  }

  const assetClass = classifyAssetType(clean, market);
  if (assetClass === "BOND") {
    return {
      symbol: clean,
      companyName: clean,
      sector: "Renta Fija",
      assetClass,
      qualityTier: "A",
      qualityBonus: 7,
      idealDipMinPct: 3,
      idealDipMaxPct: 9,
      capabilitySummary:
        "ETF de renta fija orientado a estabilidad, cobro de cupón y reserva defensiva para rotar hacia acciones en caídas.",
    };
  }
  if (assetClass === "ETF") {
    return {
      symbol: clean,
      companyName: clean,
      sector: "ETF Diversificado",
      assetClass,
      qualityTier: "A",
      qualityBonus: 7,
      idealDipMinPct: 7,
      idealDipMaxPct: 18,
      capabilitySummary:
        "Fondo diversificado ideal para acumular escalonadamente en retrocesos y mantener a largo plazo.",
    };
  }
  if (assetClass === "CRYPTO") {
    return {
      symbol: clean,
      companyName: clean.replace(/USDT$|USDC$|BUSD$/, ""),
      sector: "Cripto Activos",
      assetClass,
      qualityTier: "B",
      qualityBonus: 2,
      idealDipMinPct: 18,
      idealDipMaxPct: 40,
      capabilitySummary:
        "Activo digital de alta volatilidad: priorizar compras escalonadas únicamente tras correcciones claras.",
    };
  }
  if (assetClass === "COMMODITY") {
    return {
      symbol: clean,
      companyName: clean,
      sector: "Materias Primas",
      assetClass,
      qualityTier: "B",
      qualityBonus: 3,
      idealDipMinPct: 10,
      idealDipMaxPct: 22,
      capabilitySummary:
        "Activo cíclico real útil como cobertura inflacionaria y diversificación macro.",
    };
  }

  return {
    symbol: clean,
    companyName: clean,
    sector: "Renta Variable USA",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 4,
    idealDipMinPct: 10,
    idealDipMaxPct: 24,
    capabilitySummary:
      "Acción individual: buscamos aprovechar retrocesos hacia soportes o medias largas sin perseguir euforia.",
  };
}
