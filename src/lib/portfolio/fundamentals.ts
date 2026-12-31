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
  /** Concise Spanish role label explaining how this holding acts in a portfolio */
  investorRole: string;
  /** Key long-term compounding catalysts */
  growthDrivers: string[];
  /** Main structural or cyclical risk to monitor */
  keyRisk: string;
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
    investorRole: "Compounder de crecimiento",
    growthDrivers: [
      "Ecosistema CUDA y dominio en GPUs para centros de datos de IA",
      "Renovación anual de arquitectura (Blackwell/Rubin) con márgenes líderes",
    ],
    keyRisk: "Ciclos de capex en data centers o competencia custom de hyperscalers.",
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
    investorRole: "Líder de calidad + flujo de caja",
    growthDrivers: [
      "Chips custom (ASIC/XPU) y networking para grandes nubes de IA",
      "Ingresos recurrentes de software empresarial (VMware) y dividendo creciente",
    ],
    keyRisk: "Concentración en pocos clientes hyperscalers y endeudamiento post-VMware.",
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
    investorRole: "Monopolio tecnológico core",
    growthDrivers: [
      "Manufactura exclusiva en nodos más avanzados (3nm/2nm) y empaquetado CoWoS",
      "Demanda estructural de NVIDIA, Apple, AMD y Broadcom",
    ],
    keyRisk: "Riesgo geopolítico en Taiwán y ciclos de demanda de semiconductores.",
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
    investorRole: "Foso competitivo irreemplazable",
    growthDrivers: [
      "Único proveedor mundial de máquinas EUV y High-NA EUV",
      "Base instalada creciente con ingresos recurrentes de servicio",
    ],
    keyRisk: "Restricciones de exportación a China y retrasos en pedidos de fundiciones.",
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
    investorRole: "Retador cíclico de IA",
    growthDrivers: [
      "Ganancia sostenida de cuota en CPUs EPYC para servidores",
      "Aceleradores Instinct como alternativa real a NVIDIA",
    ],
    keyRisk: "Fuerte volatilidad y presión competitiva de software frente a CUDA.",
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
    investorRole: "Crecimiento en regalías",
    growthDrivers: [
      "Mayor tasa de regalías con arquitectura v9 en smartphones",
      "Adopción creciente en procesadores de servidor y data centers",
    ],
    keyRisk: "Valuación exigente que amplifica correcciones cuando frena el crecimiento.",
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
    investorRole: "Cíclica de memoria IA",
    growthDrivers: [
      "Demanda explosiva de memoria HBM3E/HBM4 para GPUs de IA",
      "Mayor disciplina de oferta frente a ciclos pasados",
    ],
    keyRisk: "Ciclicidad severa en precios de DRAM y NAND si hay sobreoferta.",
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
    investorRole: "Crecimiento táctico de software",
    growthDrivers: [
      "Expansión comercial rápida de su plataforma AIP",
      "Contratos gubernamentales y de defensa de largo plazo",
    ],
    keyRisk: "Múltiplos muy elevados sensibles a cualquier desaceleración comercial.",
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
    investorRole: "Táctica de alta volatilidad",
    growthDrivers: [
      "Rapidez de salida al mercado en racks con refrigeración líquida",
      "Fuerte demanda de infraestructura de IA de terceros",
    ],
    keyRisk: "Márgenes bajos, competencia comoditizada y riesgos de gobernanza.",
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
    investorRole: "Innovación de alta volatilidad",
    growthDrivers: [
      "Escala en almacenamiento energético (Megapack) y software FSD",
      "Opcionalidad futura en robotaxis y robótica humanoide",
    ],
    keyRisk: "Presión en márgenes automotrices y alta dependencia de ejecución futura.",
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
    investorRole: "Ancla compounder core",
    growthDrivers: [
      "Crecimiento estructural de Azure y cargas de IA empresarial",
      "Poder de fijación de precios en Microsoft 365 y Copilot",
    ],
    keyRisk: "Retorno más lento del esperado sobre fuertes inversiones en data centers.",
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
    investorRole: "Ancla defensiva de calidad",
    growthDrivers: [
      "Expansión de Servicios de alto margen sobre más de 2.200M de dispositivos",
      "Programa masivo de recompra de acciones y generación de caja libre",
    ],
    keyRisk: "Desaceleración en China y presión regulatoria sobre App Store.",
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
    investorRole: "Compounder de valor y calidad",
    growthDrivers: [
      "Búsqueda y YouTube combinados con IA generativa (Gemini)",
      "Fuerte expansión de rentabilidad en Google Cloud",
    ],
    keyRisk: "Litigios antimonopolio y competencia emergente en búsqueda con IA.",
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
    investorRole: "Compounder de escala global",
    growthDrivers: [
      "AWS liderando infraestructura en la nube e IA corporativa",
      "Publicidad digital de alto margen y eficiencia logística en retail",
    ],
    keyRisk: "Fuerte gasto de capital en AWS y sensibilidad al consumo global.",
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
    investorRole: "Compounder de alto retorno",
    growthDrivers: [
      "IA publicitaria aumentando conversión y precios en Instagram/Reels",
      "Monetización creciente de WhatsApp Business y eficiencia operativa",
    ],
    keyRisk: "Inversiones elevadas en IA/Reality Labs y ciclicidad publicitaria.",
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
    investorRole: "Líder de crecimiento en medios",
    growthDrivers: [
      "Escalado global del plan con publicidad y eventos en vivo",
      "Apalancamiento operativo generando flujo de caja libre creciente",
    ],
    keyRisk: "Inflación de costos de contenido y saturación en mercados maduros.",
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
    investorRole: "Infraestructura cloud en expansión",
    growthDrivers: [
      "Fuerte backlog de contratos de entrenamiento IA en OCI",
      "Migración de clientes ERP y bases de datos críticas a la nube",
    ],
    keyRisk: "Alto capex en infraestructura y fuerte deuda financiera.",
    capabilitySummary:
      "Infraestructura de bases de datos críticas y nube OCI en fuerte crecimiento por contratos de entrenamiento de IA.",
  },
  NOW: {
    companyName: "ServiceNow",
    sector: "Software Empresarial",
    assetClass: "STOCK",
    qualityTier: "A+",
    qualityBonus: 9,
    idealDipMinPct: 11,
    idealDipMaxPct: 25,
    investorRole: "Compounder SaaS empresarial",
    growthDrivers: [
      "Plataforma líder de automatización de flujos de IT y operaciones",
      "Retención neta altísima y monetización adicional de IA agéntica",
    ],
    keyRisk: "Valuación elevada y ciclos largos de aprobación en presupuestos IT.",
    capabilitySummary:
      "Sistema operativo de automatización para grandes corporaciones con ingresos recurrentes altísimos y crecimiento consistente.",
  },
  IBM: {
    companyName: "IBM",
    sector: "Software & Consultoría IA",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 9,
    idealDipMaxPct: 20,
    investorRole: "Valor defensivo + dividendo",
    growthDrivers: [
      "Red Hat y nube híbrida impulsando software de mayor margen",
      "Adopción corporativa de consultoría IA (watsonx) y flujo de caja estable",
    ],
    keyRisk: "Crecimiento orgánico más moderado frente a gigantes hyperscalers.",
    capabilitySummary:
      "Reinventada en nube híbrida (Red Hat), software empresarial y consultoría IA con dividendo sólido y baja volatilidad relativa.",
  },
  CRWD: {
    companyName: "CrowdStrike",
    sector: "Ciberseguridad",
    assetClass: "STOCK",
    qualityTier: "A",
    qualityBonus: 6,
    idealDipMinPct: 14,
    idealDipMaxPct: 30,
    investorRole: "Crecimiento en ciberseguridad",
    growthDrivers: [
      "Consolidación de plataformas de seguridad cloud en clientes enterprise",
      "Adopción multi-módulo sobre arquitectura Falcon nativa en la nube",
    ],
    keyRisk: "Riesgo reputacional/operativo ante incidentes y múltiplo exigente.",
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
    investorRole: "Líder defensivo tech",
    growthDrivers: [
      "Estrategia de plataforma única que reduce costos para grandes empresas",
      "Crecimiento sostenido en seguridad de nube y operaciones SOC con IA",
    ],
    keyRisk: "Desaceleración temporal por migraciones de contratos y competencia.",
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
    investorRole: "Fortaleza patrimonial core",
    growthDrivers: [
      "Seguros, ferrocarriles, energía y cartera de acciones blue chip",
      "Enorme reserva de liquidez lista para comprar en crisis de mercado",
    ],
    keyRisk: "Transición de liderazgo y menor crecimiento explosivo por su escala.",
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
    investorRole: "Defensiva + dividendo creciente",
    growthDrivers: [
      "Poder de fijación de precios global con modelo asset-light",
      "Más de 60 años incrementando dividendos de forma consecutiva",
    ],
    keyRisk: "Crecimiento moderado en volumen y cambios de consumo.",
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
    investorRole: "Estabilidad en salud",
    growthDrivers: [
      "Foco puro en innovación farmacéutica y tecnología médica (MedTech)",
      "Balance AAA con flujo de caja resistente a recesiones",
    ],
    keyRisk: "Expiración de patentes clave y litigios legales.",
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
    investorRole: "Ancla defensiva de cartera",
    growthDrivers: [
      "Marcas líderes esenciales en higiene y hogar con demanda inelástica",
      "Disciplina en márgenes y retorno constante vía dividendos/recompras",
    ],
    keyRisk: "Competencia de marcas blancas ante caídas del poder adquisitivo.",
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
    investorRole: "Líder financiero de calidad",
    growthDrivers: [
      "Diversificación entre banca minorista, inversión y gestión patrimonial",
      "Fortaleza de capital que le permite ganar cuota en crisis bancarias",
    ],
    keyRisk: "Sensibilidad al ciclo crediticio y fuertes recortes de tasas.",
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
    investorRole: "Peaje global compounder",
    growthDrivers: [
      "Migración secular del efectivo a pagos digitales en todo el mundo",
      "Márgenes operativos superiores al 65% con baja necesidad de capital",
    ],
    keyRisk: "Regulación de comisiones y redes locales de pago en tiempo real.",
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
    investorRole: "Columna vertebral del mercado",
    growthDrivers: [
      "Exposición directa a las 500 mayores empresas de EE.UU. auto-depurándose",
      "Crecimiento histórico compuesto respaldado por innovación y ganancias",
    ],
    keyRisk: "Correcciones macroeconómicas amplias y concentración en grandes tech.",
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
    investorRole: "Motor de crecimiento diversificado",
    growthDrivers: [
      "Concentra las 100 líderes tecnológicas y de innovación de EE.UU.",
      "Reduce riesgo individual manteniendo exposición a IA, nube y software",
    ],
    keyRisk: "Mayor drawdown en subas rápidas de tasas de interés reales.",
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
    investorRole: "Blue chips consolidadas",
    growthDrivers: [
      "30 empresas industriales, financieras y de consumo líderes",
      "Menor volatilidad relativa y pago mensual de dividendos",
    ],
    keyRisk: "Menor exposición al crecimiento secular de tecnología pura.",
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
    investorRole: "Acelerador cíclico doméstico",
    growthDrivers: [
      "Alta sensibilidad positiva a ciclos de baja de tasas y crecimiento USA",
      "Diversificación fuera de mega-caps tecnológicas",
    ],
    keyRisk: "Mayor vulnerabilidad financiera de pequeñas empresas en recesiones.",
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
    investorRole: "Renta y calidad de dividendos",
    growthDrivers: [
      "Filtro estricto de flujo de caja, ROE y sostenibilidad de dividendos",
      "Crecimiento histórico compuesto de la renta anual",
    ],
    keyRisk: "Rezago relativo en rallys concentrados únicamente en tecnología.",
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
    investorRole: "Reserva líquida de seguridad",
    growthDrivers: [
      "Pago mensual respaldado por deuda soberana de EE.UU. de corto plazo",
      "Volatilidad mínima para esperar grandes oportunidades en acciones",
    ],
    keyRisk: "Bajo retorno real si la inflación supera a las tasas de corto plazo.",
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
    investorRole: "Estabilizador macro de cartera",
    growthDrivers: [
      "Apreciación de precio si bajan las tasas de referencia de la Fed",
      "Cobertura clásica en episodios de desaceleración económica",
    ],
    keyRisk: "Pérdidas temporales de precio ante repuntes inflacionarios.",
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
    investorRole: "Cobertura de duración larga",
    growthDrivers: [
      "Potente suba de capital en ciclos de recorte profundo de tasas",
      "Generación de cupón soberano sin riesgo de default",
    ],
    keyRisk: "Alta volatilidad ante déficits fiscales o inflación persistente.",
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
    investorRole: "Base diversificada de renta fija",
    growthDrivers: [
      "Amplia canasta de Tesoros, hipotecarios y corporativos IG de EE.UU.",
      "Ingreso mensual estable con costos mínimos",
    ],
    keyRisk: "Sensibilidad moderada a cambios en la curva de rendimientos.",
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
    investorRole: "Renta corporativa IG",
    growthDrivers: [
      "Mayor tasa que los bonos del Tesoro con empresas sólidas",
      "Doble motor de cupón y compresión de spreads en calma macro",
    ],
    keyRisk: "Ampliación de spreads de crédito durante recesiones severas.",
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
    investorRole: "Cobertura contra inflación",
    growthDrivers: [
      "Ajuste directo del capital por inflación CPI de EE.UU.",
      "Protege poder adquisitivo en entornos de precios persistentes",
    ],
    keyRisk: "Subas fuertes en tasas reales afectan su cotización de mercado.",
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
    investorRole: "Referencia institucional renta fija",
    growthDrivers: [
      "Estándar para carteras conservadoras y balanceadas 60/40",
      "Flujo de ingresos constante con riesgo crediticio controlado",
    ],
    keyRisk: "Movimientos adversos ante inflación o alzas inesperadas de tasas.",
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
    investorRole: "Refugio patrimonial real",
    growthDrivers: [
      "Demanda sostenida de bancos centrales y protección ante deuda fiscal",
      "Baja correlación con acciones en crisis geopolíticas o monetarias",
    ],
    keyRisk: "No genera flujo de caja y sufre si suben bruscamente tasas reales.",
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
    investorRole: "Cobertura + beta industrial",
    growthDrivers: [
      "Demanda creciente en paneles solares, electrónica y transición energética",
      "Efecto multiplicador en ciclos alcistas de metales preciosos",
    ],
    keyRisk: "Volatilidad mucho más elevada que el oro en contracciones industriales.",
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
    investorRole: "Insumo de electrificación e IA",
    growthDrivers: [
      "Cuello de botella en redes eléctricas, data centers y energías limpias",
      "Oferta minera restringida por baja inversión de largo plazo",
    ],
    keyRisk: "Fuerte sensibilidad al ciclo de construcción e industria de China.",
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
    investorRole: "Cobertura energética cíclica",
    growthDrivers: [
      "Protección ante shocks geopolíticos o inflacionarios de oferta",
      "Demanda global aún resiliente en transporte e industria",
    ],
    keyRisk: "Muy cíclico y dependiente de decisiones de producción de OPEP+.",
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
    investorRole: "Cobertura energética global",
    growthDrivers: [
      "Referencia internacional del crudo sensible a restricciones de oferta",
      "Cobertura directa ante repuntes de inflación energética",
    ],
    keyRisk: "Alta volatilidad ante desaceleración económica mundial.",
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
    investorRole: "Táctica estacional extrema",
    growthDrivers: [
      "Exportaciones de GNL y mayor consumo eléctrico de data centers",
      "Rebotes agresivos desde pisos estacionales de sobreoferta",
    ],
    keyRisk: "Volatilidad extrema por clima y almacenamiento.",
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
    investorRole: "Reserva digital asimétrica",
    growthDrivers: [
      "Oferta fija de 21M y creciente adopción institucional vía ETFs spot",
      "Potencial asimétrico en ciclos globales de liquidez",
    ],
    keyRisk: "Drawdowns históricos profundos (30%–70%) y cambios regulatorios.",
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
    investorRole: "Infraestructura cripto líder",
    growthDrivers: [
      "Ecosistema dominante en stablecoins, DeFi y tokenización RWA",
      "Escalado vía redes capa 2 y rendimiento por staking",
    ],
    keyRisk: "Competencia de blockchains más rápidas y ciclos cripto bajistas.",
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
    investorRole: "Crecimiento cripto de alta beta",
    growthDrivers: [
      "Alta velocidad y costos mínimos atrayendo volumen minorista y DeFi",
      "Fuerte ecosistema de desarrolladores y aplicaciones de consumo",
    ],
    keyRisk: "Alta volatilidad y riesgo de congestión o competencia entre L1s.",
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
    investorRole: "Ecosistema exchange & L1",
    growthDrivers: [
      "Utilidad directa en Binance y actividad sostenida en BNB Chain",
      "Mecanismo deflacionario de quema trimestral de tokens",
    ],
    keyRisk: "Riesgo regulatorio y dependencia de un único ecosistema centralizado.",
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
      investorRole: "Estabilizador defensivo",
      growthDrivers: [
        "Cobro periódico de cupón con menor volatilidad que acciones",
        "Reserva estratégica para rotar hacia renta variable en crisis",
      ],
      keyRisk: "Presión de precios ante repuntes inesperados de inflación o tasas.",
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
      investorRole: "Base diversificada de largo plazo",
      growthDrivers: [
        "Diversificación instantánea que reduce el riesgo de una empresa aislada",
        "Rebalanceo automático hacia las ganadoras del índice",
      ],
      keyRisk: "Acompaña las caídas generales del mercado o sector.",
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
      investorRole: "Posición asimétrica de riesgo",
      growthDrivers: [
        "Exposición opcional al crecimiento del ecosistema cripto",
        "Rebotes intensos desde fases de capitulación de mercado",
      ],
      keyRisk: "Volatilidad extrema y riesgo de pérdida permanente en altcoins.",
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
      investorRole: "Cobertura real inflacionaria",
      growthDrivers: [
        "Baja correlación con acciones tecnológicas en entornos de inflación",
        "Soporte estructural por restricciones de oferta física",
      ],
      keyRisk: "Ciclos prolongados sin flujo de caja ni dividendos.",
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
    investorRole: "Acción individual selectiva",
    growthDrivers: [
      "Potencial de crecimiento operativo e innovación en su industria",
      "Mejor relación riesgo/retorno al entrar en retrocesos saludables",
    ],
    keyRisk: "Riesgo específico de negocio, valuación y ejecución trimestral.",
    capabilitySummary:
      "Acción individual: buscamos aprovechar retrocesos hacia soportes o medias largas sin perseguir euforia.",
  };
}
