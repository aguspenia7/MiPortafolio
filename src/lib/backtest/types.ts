import { z } from "zod";
import { MarketType, Timeframe } from "@/lib/types";

export const maTypeSchema = z.enum(["EMA", "SMA", "WMA"]);
export type MaType = z.infer<typeof maTypeSchema>;

export const logicOperatorSchema = z.enum(["AND", "OR"]);
export type LogicOperator = z.infer<typeof logicOperatorSchema>;

export const maConditionSchema = z.enum([
  "CROSS_ABOVE",
  "CROSS_BELOW",
  "ABOVE",
  "BELOW",
]);
export type MaCondition = z.infer<typeof maConditionSchema>;

export const rsiOperatorSchema = z.enum([
  "LT",
  "LTE",
  "GT",
  "GTE",
  "CROSS_ABOVE",
  "CROSS_BELOW",
]);
export type RsiOperator = z.infer<typeof rsiOperatorSchema>;

export const srBounceTypeSchema = z.enum([
  "SUPPORT_BOUNCE",
  "RESISTANCE_BOUNCE",
]);
export type SrBounceType = z.infer<typeof srBounceTypeSchema>;

export const maCrossRuleSchema = z.object({
  id: z.string().min(1),
  type: z.literal("MA_CROSS"),
  fastType: maTypeSchema,
  fastPeriod: z.coerce.number().int().min(2).max(300),
  slowType: maTypeSchema,
  slowPeriod: z.coerce.number().int().min(3).max(500),
  condition: maConditionSchema,
});

export const rsiLevelRuleSchema = z.object({
  id: z.string().min(1),
  type: z.literal("RSI_LEVEL"),
  period: z.coerce.number().int().min(2).max(100),
  operator: rsiOperatorSchema,
  threshold: z.coerce.number().min(1).max(99),
});

export const srBounceRuleSchema = z.object({
  id: z.string().min(1),
  type: z.literal("SR_BOUNCE"),
  bounceType: srBounceTypeSchema,
  pivotLeft: z.coerce.number().int().min(2).max(20),
  pivotRight: z.coerce.number().int().min(1).max(20),
  tolerancePct: z.coerce.number().min(0.05).max(5),
});

export const strategyRuleSchema = z.discriminatedUnion("type", [
  maCrossRuleSchema,
  rsiLevelRuleSchema,
  srBounceRuleSchema,
]);

export type MaCrossRule = z.infer<typeof maCrossRuleSchema>;
export type RsiLevelRule = z.infer<typeof rsiLevelRuleSchema>;
export type SrBounceRule = z.infer<typeof srBounceRuleSchema>;
export type StrategyRule = z.infer<typeof strategyRuleSchema>;

export const strategyConfigSchema = z.object({
  name: z.string().trim().max(80).optional(),
  symbol: z
    .string()
    .trim()
    .min(1, "El símbolo es obligatorio.")
    .max(20, "El símbolo es demasiado largo.")
    .regex(/^[A-Za-z0-9.\-^=]+$/, "El símbolo contiene caracteres inválidos.")
    .transform((v) => v.toUpperCase()),
  market: z.enum(["CRYPTO", "USA", "COMMODITIES"]).default("CRYPTO"),
  timeframe: z.enum(["15m", "1h", "4h", "1d"]).default("4h"),
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha 'Desde' inválido (YYYY-MM-DD)."),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha 'Hasta' inválido (YYYY-MM-DD)."),
  initialCapital: z.coerce.number().min(10).max(100_000_000).default(1000),
  positionSizePct: z.coerce.number().min(1).max(100).default(100),
  feePct: z.coerce.number().min(0).max(5).default(0.1),
  longEnabled: z.boolean().default(true),
  longLogic: logicOperatorSchema.default("AND"),
  longRules: z.array(strategyRuleSchema).max(10).default([]),
  shortEnabled: z.boolean().default(false),
  shortLogic: logicOperatorSchema.default("AND"),
  shortRules: z.array(strategyRuleSchema).max(10).default([]),
  stopLossPct: z.coerce.number().min(0.1).max(95).default(2.5),
  takeProfitPct: z.coerce.number().min(0.1).max(500).default(5.0),
  trailingStop: z.boolean().default(false),
  trailingPct: z.coerce.number().min(0.1).max(50).default(2.0),
});

export type StrategyConfig = z.infer<typeof strategyConfigSchema>;

export type TradeSide = "LONG" | "SHORT";
export type TradeExitReason = "TP" | "SL" | "TRAILING_SL" | "END_OF_DATA";

export interface SimulatedTrade {
  tradeIndex: number;
  side: TradeSide;
  entryTime: number; // Unix seconds
  exitTime: number; // Unix seconds
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  positionUsd: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  feeUsd: number;
  pnlUsd: number;
  pnlPct: number;
  equityAfter: number;
  exitReason: TradeExitReason;
  triggerReasons: string[];
}

export interface EquityPoint {
  time: number; // Unix seconds
  equity: number;
  buyAndHold: number;
  drawdownPct: number; // <= 0
}

export interface BacktestMetrics {
  initialCapital: number;
  finalCapital: number;
  netReturnUsd: number;
  netReturnPct: number;
  buyAndHoldFinalUsd: number;
  buyAndHoldReturnPct: number;
  alphaVsBuyAndHoldPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  maxDrawdownUsd: number;
  avgWinPct: number;
  avgLossPct: number;
  avgWinUsd: number;
  avgLossUsd: number;
  avgRiskReward: number;
  expectancyUsd: number;
  totalFeesUsd: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  longTrades: number;
  shortTrades: number;
}

export interface ChartOverlayLine {
  id: string;
  label: string;
  color: string;
  points: Array<{ time: number; value: number }>;
}

export interface ChartOverlays {
  movingAverages: ChartOverlayLine[];
  supportLevels: number[];
  resistanceLevels: number[];
}

export interface BacktestRunResult {
  symbol: string;
  market: MarketType;
  timeframe: Timeframe;
  fromDate: string;
  toDate: string;
  barsTested: number;
  warmupCount: number;
  source?: string;
  warning?: string;
  configSnapshot: StrategyConfig;
  metrics: BacktestMetrics;
  trades: SimulatedTrade[];
  equityCurve: EquityPoint[];
  overlays: ChartOverlays;
  executedAt: string;
}

export function getRequiredWarmupBars(
  config: Pick<
    StrategyConfig,
    "longEnabled" | "longRules" | "shortEnabled" | "shortRules"
  >,
): number {
  let maxPeriod = 200;

  const inspectRules = (rules: StrategyRule[]) => {
    for (const rule of rules) {
      if (rule.type === "MA_CROSS") {
        maxPeriod = Math.max(maxPeriod, rule.fastPeriod, rule.slowPeriod);
      } else if (rule.type === "RSI_LEVEL") {
        maxPeriod = Math.max(maxPeriod, rule.period * 2);
      } else if (rule.type === "SR_BOUNCE") {
        maxPeriod = Math.max(maxPeriod, (rule.pivotLeft + rule.pivotRight) * 5);
      }
    }
  };

  if (config.longEnabled) inspectRules(config.longRules);
  if (config.shortEnabled) inspectRules(config.shortRules);

  return Math.max(220, Math.min(500, maxPeriod + 30));
}

export interface StrategyPreset {
  id: string;
  name: string;
  description: string;
  patch: Pick<
    StrategyConfig,
    | "name"
    | "longEnabled"
    | "longLogic"
    | "longRules"
    | "shortEnabled"
    | "shortLogic"
    | "shortRules"
    | "stopLossPct"
    | "takeProfitPct"
    | "trailingStop"
    | "trailingPct"
  >;
}

export const STRATEGY_PRESETS: StrategyPreset[] = [
  {
    id: "ema-20-200",
    name: "Cruce EMA 20 / 200",
    description: "Seguidor de tendencia clásico (Long & Short opcional).",
    patch: {
      name: "Cruce EMA 20 / EMA 200",
      longEnabled: true,
      longLogic: "AND",
      longRules: [
        {
          id: "preset-ema-long-1",
          type: "MA_CROSS",
          fastType: "EMA",
          fastPeriod: 20,
          slowType: "EMA",
          slowPeriod: 200,
          condition: "CROSS_ABOVE",
        },
      ],
      shortEnabled: false,
      shortLogic: "AND",
      shortRules: [
        {
          id: "preset-ema-short-1",
          type: "MA_CROSS",
          fastType: "EMA",
          fastPeriod: 20,
          slowType: "EMA",
          slowPeriod: 200,
          condition: "CROSS_BELOW",
        },
      ],
      stopLossPct: 3.0,
      takeProfitPct: 7.5,
      trailingStop: false,
      trailingPct: 2.5,
    },
  },
  {
    id: "trend-rsi",
    name: "Tendencia + RSI",
    description: "Compra retrocesos en RSI sobrevendido dentro de tendencia alcista.",
    patch: {
      name: "Tendencia EMA + RSI Sobrevendido",
      longEnabled: true,
      longLogic: "AND",
      longRules: [
        {
          id: "preset-trsi-1",
          type: "MA_CROSS",
          fastType: "EMA",
          fastPeriod: 20,
          slowType: "EMA",
          slowPeriod: 200,
          condition: "ABOVE",
        },
        {
          id: "preset-trsi-2",
          type: "RSI_LEVEL",
          period: 14,
          operator: "LT",
          threshold: 35,
        },
      ],
      shortEnabled: false,
      shortLogic: "AND",
      shortRules: [
        {
          id: "preset-trsi-s1",
          type: "MA_CROSS",
          fastType: "EMA",
          fastPeriod: 20,
          slowType: "EMA",
          slowPeriod: 200,
          condition: "BELOW",
        },
        {
          id: "preset-trsi-s2",
          type: "RSI_LEVEL",
          period: 14,
          operator: "GT",
          threshold: 65,
        },
      ],
      stopLossPct: 2.5,
      takeProfitPct: 5.5,
      trailingStop: false,
      trailingPct: 2.0,
    },
  },
  {
    id: "sr-bounce-rsi",
    name: "Rebote S/R + RSI",
    description: "Rebote en soporte confirmado por pivotes + RSI bajo + Trailing Stop.",
    patch: {
      name: "Rebote en Soporte + RSI",
      longEnabled: true,
      longLogic: "AND",
      longRules: [
        {
          id: "preset-sr-1",
          type: "SR_BOUNCE",
          bounceType: "SUPPORT_BOUNCE",
          pivotLeft: 5,
          pivotRight: 5,
          tolerancePct: 0.6,
        },
        {
          id: "preset-sr-2",
          type: "RSI_LEVEL",
          period: 14,
          operator: "LT",
          threshold: 42,
        },
      ],
      shortEnabled: false,
      shortLogic: "AND",
      shortRules: [
        {
          id: "preset-sr-s1",
          type: "SR_BOUNCE",
          bounceType: "RESISTANCE_BOUNCE",
          pivotLeft: 5,
          pivotRight: 5,
          tolerancePct: 0.6,
        },
        {
          id: "preset-sr-s2",
          type: "RSI_LEVEL",
          period: 14,
          operator: "GT",
          threshold: 58,
        },
      ],
      stopLossPct: 2.0,
      takeProfitPct: 6.0,
      trailingStop: true,
      trailingPct: 2.2,
    },
  },
];
