import { randomUUID } from "crypto";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { RadarSignal } from "@/lib/radar/evaluator";
import { MarketType } from "@/lib/types";
import { getActiveBroker } from "./broker";
import {
  AnnualCycleProgress,
  PRESET_PORTFOLIOS,
  PortfolioCategory,
  RiskProfile,
  getAnnualCycleProgress,
  inferSymbolMarket,
  parseSymbolsJson,
} from "./presets";
import { fetchLivePricesWithVenue } from "./prices";

export const DEFAULT_ACCOUNT_ID = "default";
const SNAPSHOT_MIN_INTERVAL_MS = 5 * 60_000;

export type CloseReason =
  | "TP"
  | "SL"
  | "LIQUIDATED"
  | "MANUAL"
  | "REBALANCE_EXIT"
  | "TREND_EXIT"
  | "ROTATION"
  | "YEAR_END";

export function computeLiquidationPrice(
  side: "LONG" | "SHORT",
  entryPrice: number,
  leverage: number,
): number {
  const safeLev = Math.max(1, leverage);
  // Isolated-margin conservative approximation (maintenance margin buffer ~10% of initial margin)
  const buffer = 0.9 / safeLev;
  return side === "LONG"
    ? entryPrice * Math.max(0.01, 1 - buffer)
    : entryPrice * (1 + buffer);
}

export interface PositionValuation {
  unrealizedPnlUsd: number;
  unrealizedPnlPct: number; // ROE % on margin (`allocatedUsd`)
  markValueUsd: number;
  estExitFeeUsd: number;
}

export function computePositionValuation(params: {
  side: "LONG" | "SHORT";
  entryPrice: number;
  markPrice: number;
  quantity: number;
  allocatedUsd: number; // Isolated Margin
  entryFeeUsd: number;
  feePct: number;
}): PositionValuation {
  const { side, entryPrice, markPrice, quantity, allocatedUsd, entryFeeUsd, feePct } = params;
  const feeRate = feePct / 100;
  const grossPnl =
    side === "LONG"
      ? (markPrice - entryPrice) * quantity
      : (entryPrice - markPrice) * quantity;
  const estExitFeeUsd = quantity * markPrice * feeRate;
  const rawNet = grossPnl - entryFeeUsd - estExitFeeUsd;
  // Isolated margin caps loss at -allocatedUsd (-100% ROE)
  const unrealizedPnlUsd = Math.max(-allocatedUsd, rawNet);
  const unrealizedPnlPct = allocatedUsd > 0 ? (unrealizedPnlUsd / allocatedUsd) * 100 : 0;
  const markValueUsd = Math.max(0, allocatedUsd + unrealizedPnlUsd);

  return {
    unrealizedPnlUsd: Math.round(unrealizedPnlUsd * 100) / 100,
    unrealizedPnlPct: Math.round(unrealizedPnlPct * 100) / 100,
    markValueUsd: Math.round(markValueUsd * 100) / 100,
    estExitFeeUsd: Math.round(estExitFeeUsd * 10000) / 10000,
  };
}

export function checkStopTakeProfitHit(params: {
  side: "LONG" | "SHORT";
  markPrice: number;
  stopLoss: number;
  takeProfit: number;
  liquidationPrice?: number | null;
}): { hit: "LIQUIDATED" | "TP" | "SL" | null; fillPrice: number } {
  const { side, markPrice, stopLoss, takeProfit, liquidationPrice } = params;
  if (side === "LONG") {
    if (liquidationPrice && markPrice <= liquidationPrice) {
      return { hit: "LIQUIDATED", fillPrice: liquidationPrice };
    }
    if (markPrice <= stopLoss) return { hit: "SL", fillPrice: stopLoss };
    if (markPrice >= takeProfit) return { hit: "TP", fillPrice: takeProfit };
    return { hit: null, fillPrice: markPrice };
  }
  if (liquidationPrice && markPrice >= liquidationPrice) {
    return { hit: "LIQUIDATED", fillPrice: liquidationPrice };
  }
  if (markPrice >= stopLoss) return { hit: "SL", fillPrice: stopLoss };
  if (markPrice <= takeProfit) return { hit: "TP", fillPrice: takeProfit };
  return { hit: null, fillPrice: markPrice };
}

export interface PortfolioDecisionDTO {
  id: string;
  action: string;
  symbol: string | null;
  side: string | null;
  reason: string;
  equityUsd: number;
  createdAt: string;
}

export interface PortfolioAnnualResultDTO {
  id: string;
  accountId: string;
  accountName?: string;
  category?: string;
  year: number;
  startEquity: number;
  endEquity: number;
  returnUsd: number;
  returnPct: number;
  totalTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  closedAt: string;
}

export interface PaperPortfolioState {
  account: {
    id: string;
    name: string;
    description: string;
    category: string;
    riskProfile: string;
    isPreset: boolean;
    symbols: string[];
    allowShorts: boolean;
    cycleYear: number;
    cycleStartedAt: string;
    yearStartEquity: number;
    lastDecisionAt: string | null;
    lastDecisionSummary: string | null;
    initialBalance: number;
    cashBalance: number;
    autoFollowEnabled: boolean;
    allocationPct: number;
    maxOpenPositions: number;
    feePct: number;
    maxLeverage: number;
    autoLeverage: boolean;
    executionMode: string;
  };
  summary: {
    equityUsd: number;
    cashUsd: number;
    investedUsd: number;
    totalNotionalUsd: number;
    unrealizedPnlUsd: number;
    realizedPnlUsd: number;
    totalReturnUsd: number;
    totalReturnPct: number;
    openCount: number;
    closedCount: number;
    winsCount: number;
    lossesCount: number;
    winRatePct: number;
    profitFactor: number;
    maxDrawdownPct: number;
    expectancyUsd: number;
  };
  openPositions: Array<{
    id: string;
    symbol: string;
    market: string;
    timeframe: string;
    patternId: string;
    patternName: string;
    side: string;
    leverage: number;
    liquidationPrice: number | null;
    priceVenue: string;
    signalScore: number;
    entryPrice: number;
    currentPrice: number;
    stopLoss: number;
    takeProfit: number;
    quantity: number;
    notionalUsd: number;
    allocatedUsd: number;
    unrealizedPnlUsd: number;
    unrealizedPnlPct: number;
    sourceWinRatePct: number;
    sourceWilsonPct: number;
    openedAt: string;
  }>;
  closedPositions: Array<{
    id: string;
    symbol: string;
    market: string;
    timeframe: string;
    patternId: string;
    patternName: string;
    side: string;
    leverage: number;
    priceVenue: string;
    entryPrice: number;
    exitPrice: number;
    stopLoss: number;
    takeProfit: number;
    allocatedUsd: number;
    notionalUsd: number;
    realizedPnlUsd: number;
    realizedPnlPct: number;
    closeReason: string;
    sourceWinRatePct: number;
    openedAt: string;
    closedAt: string;
  }>;
  snapshots: Array<{
    time: number;
    equityUsd: number;
    cashUsd: number;
    unrealizedPnlUsd: number;
    openPositions: number;
  }>;
  decisions: PortfolioDecisionDTO[];
  annualResults: PortfolioAnnualResultDTO[];
  syncedAt: string;
}

export interface PortfolioLeaderboardCard {
  id: string;
  name: string;
  description: string;
  category: string;
  riskProfile: string;
  isPreset: boolean;
  symbols: string[];
  allowShorts: boolean;
  autoFollowEnabled: boolean;
  maxLeverage: number;
  allocationPct: number;
  maxOpenPositions: number;
  cycleYear: number;
  lastDecisionAt: string | null;
  lastDecisionSummary: string | null;
  summary: {
    equityUsd: number;
    initialBalance: number;
    totalReturnUsd: number;
    totalReturnPct: number;
    unrealizedPnlUsd: number;
    realizedPnlUsd: number;
    openCount: number;
    closedCount: number;
    winRatePct: number;
    profitFactor: number;
    maxDrawdownPct: number;
  };
  openSymbols: string[];
  sparkline: number[];
}

export interface PortfoliosLeaderboardResponse {
  cycle: AnnualCycleProgress;
  portfolios: PortfolioLeaderboardCard[];
  annualHistory: PortfolioAnnualResultDTO[];
  syncedAt: string;
}

export async function ensurePresetPortfolios(): Promise<void> {
  await ensureSqliteWal();
  const currentYear = new Date().getUTCFullYear();

  for (const preset of PRESET_PORTFOLIOS) {
    const existing = await prisma.paperAccount.findUnique({
      where: { id: preset.id },
      select: { id: true },
    });
    if (existing) continue;

    try {
      await prisma.paperAccount.create({
        data: {
          id: preset.id,
          name: preset.name,
          description: preset.description,
          category: preset.category,
          riskProfile: preset.riskProfile,
          isPreset: true,
          symbolsJson: JSON.stringify(preset.symbols),
          allowShorts: preset.allowShorts,
          cycleYear: currentYear,
          cycleStartedAt: new Date(),
          yearStartEquity: preset.initialBalance,
          initialBalance: preset.initialBalance,
          cashBalance: preset.initialBalance,
          autoFollowEnabled: true,
          allocationPct: preset.allocationPct,
          maxOpenPositions: preset.maxOpenPositions,
          feePct: 0.1,
          maxLeverage: preset.maxLeverage,
          autoLeverage: preset.autoLeverage,
          executionMode: "PAPER",
          lastDecisionSummary: "Activa 24/7 — esperando próxima evaluación de mercado.",
        },
      });

      await prisma.paperEquitySnapshot.create({
        data: {
          accountId: preset.id,
          equityUsd: preset.initialBalance,
          cashUsd: preset.initialBalance,
          unrealizedPnlUsd: 0,
          openPositions: 0,
        },
      });
    } catch {
      // Another concurrent cold-start request already created this preset safely
    }
  }
}

export async function ensurePaperAccount(accountId = DEFAULT_ACCOUNT_ID) {
  await ensureSqliteWal();
  let account = await prisma.paperAccount.findUnique({
    where: { id: accountId },
  });

  if (!account) {
    if (accountId === DEFAULT_ACCOUNT_ID || PRESET_PORTFOLIOS.some((p) => p.id === accountId)) {
      await ensurePresetPortfolios();
      account = await prisma.paperAccount.findUnique({
        where: { id: accountId },
      });
    }
  }

  if (!account) {
    throw new Error(`La cartera "${accountId}" no existe.`);
  }

  return account;
}

export async function computeCurrentEquityAndRecordSnapshot(
  accountId = DEFAULT_ACCOUNT_ID,
  force = false,
): Promise<number> {
  const account = await ensurePaperAccount(accountId);
  const openPos = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "OPEN" },
  });

  let investedValue = 0;
  let totalUnrealized = 0;
  for (const p of openPos) {
    investedValue += Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);
    totalUnrealized += p.unrealizedPnlUsd;
  }

  const equityUsd = Math.round((account.cashBalance + investedValue) * 100) / 100;

  if (!force) {
    const lastSnap = await prisma.paperEquitySnapshot.findFirst({
      where: { accountId: account.id },
      orderBy: { recordedAt: "desc" },
    });
    if (lastSnap && Date.now() - lastSnap.recordedAt.getTime() < SNAPSHOT_MIN_INTERVAL_MS) {
      return equityUsd;
    }
  }

  await prisma.paperEquitySnapshot.create({
    data: {
      accountId: account.id,
      equityUsd,
      cashUsd: Math.round(account.cashBalance * 100) / 100,
      unrealizedPnlUsd: Math.round(totalUnrealized * 100) / 100,
      openPositions: openPos.length,
    },
  });

  return equityUsd;
}

export async function checkAndRolloverPortfolioYear(
  accountId: string,
  livePriceMap?: Record<string, { price: number; venue: string }>,
): Promise<boolean> {
  const account = await ensurePaperAccount(accountId);
  const currentYear = new Date().getUTCFullYear();
  if (account.cycleYear >= currentYear) return false;

  const closingYear = account.cycleYear;
  const openRows = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "OPEN" },
  });

  for (const pos of openRows) {
    const px = livePriceMap?.[pos.symbol.toUpperCase()]?.price ?? pos.currentPrice;
    await closePaperPosition(pos.id, px, "YEAR_END");
  }

  const refreshedAccount = await ensurePaperAccount(account.id);
  const closedRows = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "CLOSED" },
  });
  const snapshots = await prisma.paperEquitySnapshot.findMany({
    where: { accountId: account.id },
    orderBy: { recordedAt: "asc" },
  });

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  for (const c of closedRows) {
    const rp = c.realizedPnlUsd ?? 0;
    if (rp > 0) {
      wins++;
      grossProfit += rp;
    } else if (rp < 0) {
      grossLoss += Math.abs(rp);
    }
  }

  let peakEquity = refreshedAccount.yearStartEquity || refreshedAccount.initialBalance;
  let maxDrawdownPct = 0;
  for (const s of snapshots) {
    if (s.equityUsd > peakEquity) peakEquity = s.equityUsd;
    const ddPct = peakEquity > 0 ? ((peakEquity - s.equityUsd) / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
  }

  const startEquity = refreshedAccount.yearStartEquity || refreshedAccount.initialBalance;
  const endEquity = Math.round(refreshedAccount.cashBalance * 100) / 100;
  const returnUsd = Math.round((endEquity - startEquity) * 100) / 100;
  const returnPct =
    startEquity > 0 ? Math.round((returnUsd / startEquity) * 10000) / 100 : 0;
  const totalTrades = closedRows.length;
  const winRatePct =
    totalTrades > 0 ? Math.round((wins / totalTrades) * 1000) / 10 : 0;
  const profitFactor =
    grossLoss > 0
      ? Math.round((grossProfit / grossLoss) * 100) / 100
      : grossProfit > 0
        ? 999
        : 0;

  await prisma.portfolioAnnualResult.upsert({
    where: { accountId_year: { accountId: account.id, year: closingYear } },
    update: {
      startEquity,
      endEquity,
      returnUsd,
      returnPct,
      totalTrades,
      winRatePct,
      profitFactor,
      maxDrawdownPct: Math.round(maxDrawdownPct * 100) / 100,
      closedAt: new Date(),
    },
    create: {
      accountId: account.id,
      year: closingYear,
      startEquity,
      endEquity,
      returnUsd,
      returnPct,
      totalTrades,
      winRatePct,
      profitFactor,
      maxDrawdownPct: Math.round(maxDrawdownPct * 100) / 100,
    },
  });

  const resetCapital = 10000;
  await prisma.paperPosition.deleteMany({ where: { accountId: account.id } });
  await prisma.paperEquitySnapshot.deleteMany({ where: { accountId: account.id } });
  await prisma.paperAccount.update({
    where: { id: account.id },
    data: {
      cycleYear: currentYear,
      cycleStartedAt: new Date(),
      yearStartEquity: resetCapital,
      initialBalance: resetCapital,
      cashBalance: resetCapital,
      lastDecisionAt: new Date(),
      lastDecisionSummary: `Cierre anual ${closingYear}: ${returnPct >= 0 ? "+" : ""}${returnPct.toFixed(2)}%. Nuevo ciclo ${currentYear} iniciado en $${resetCapital.toLocaleString("en-US")}.`,
    },
  });

  await prisma.paperEquitySnapshot.create({
    data: {
      accountId: account.id,
      equityUsd: resetCapital,
      cashUsd: resetCapital,
      unrealizedPnlUsd: 0,
      openPositions: 0,
    },
  });

  await prisma.portfolioDecisionLog.create({
    data: {
      accountId: account.id,
      action: "YEAR_ROLLOVER",
      reason: `Ciclo ${closingYear} archivado (${returnPct >= 0 ? "+" : ""}${returnPct.toFixed(2)}%, ${totalTrades} trades). Inicia competencia ${currentYear} con $10,000.`,
      equityUsd: resetCapital,
    },
  });

  return true;
}

export interface OpenPaperPositionInput {
  signalKey?: string;
  symbol: string;
  market: MarketType;
  timeframe: string;
  patternId: string;
  patternName: string;
  side: "LONG" | "SHORT";
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  leverage?: number;
  signalScore?: number;
  priceVenue?: string;
  sourceWinRatePct?: number;
  sourceWilsonPct?: number;
}

export async function openPaperPosition(
  input: OpenPaperPositionInput,
  accountId = DEFAULT_ACCOUNT_ID,
) {
  await ensurePaperAccount(accountId);
  const symbol = input.symbol.trim().toUpperCase();
  const broker = getActiveBroker("PAPER");
  const defaultVenue = input.market === "CRYPTO" ? "BINANCE_24_7" : "HYPERLIQUID_24_7";

  const created = await prisma.$transaction(
    async (tx) => {
      // Acquire portable row-level write lock on PaperAccount (serializes concurrent serverless calls)
      const account = await tx.paperAccount.update({
        where: { id: accountId },
        data: { updatedAt: new Date() },
      });

      if (input.signalKey) {
        const dupKey = await tx.paperPosition.findUnique({
          where: { accountId_signalKey: { accountId: account.id, signalKey: input.signalKey } },
        });
        if (dupKey) {
          throw new Error("Esta señal ya fue operada anteriormente en esta cartera.");
        }
      }

      const openPositions = await tx.paperPosition.findMany({
        where: { accountId: account.id, status: "OPEN" },
      });

      if (openPositions.some((p) => p.symbol === symbol)) {
        throw new Error(`Ya tenés una posición abierta en ${symbol} en esta cartera.`);
      }

      if (openPositions.length >= account.maxOpenPositions) {
        throw new Error(
          `Límite alcanzado (${account.maxOpenPositions} posiciones abiertas simultáneas).`,
        );
      }

      let currentInvested = 0;
      for (const p of openPositions) {
        currentInvested += Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);
      }
      const currentEquity = account.cashBalance + currentInvested;
      const targetMargin = currentEquity * (account.allocationPct / 100);
      const allocatedUsd =
        Math.round(Math.min(account.cashBalance, targetMargin) * 100) / 100;

      if (allocatedUsd < 20) {
        throw new Error("Saldo disponible insuficiente para abrir una nueva posición demo.");
      }

      const requestedLev = account.autoLeverage ? (input.leverage ?? 1) : account.maxLeverage;
      const effectiveLev = Math.max(1, Math.min(account.maxLeverage, Math.round(requestedLev)));
      const notionalUsd = allocatedUsd * effectiveLev;
      const feeRate = account.feePct / 100;
      const entryFeeUsd = notionalUsd * feeRate;
      const quantity = notionalUsd / input.entryPrice;
      const liquidationPrice =
        effectiveLev <= 1
          ? null
          : computeLiquidationPrice(input.side, input.entryPrice, effectiveLev);

      const fill = await broker.openOrder({
        signalKey: input.signalKey,
        symbol,
        market: input.market,
        side: input.side,
        entryPrice: input.entryPrice,
        stopLoss: input.stopLoss,
        takeProfit: input.takeProfit,
        allocatedUsd,
        quantity,
      });

      const val = computePositionValuation({
        side: input.side,
        entryPrice: fill.filledPrice,
        markPrice: fill.filledPrice,
        quantity,
        allocatedUsd,
        entryFeeUsd,
        feePct: account.feePct,
      });

      // Atomic conditional cash decrement (never allows negative balance or phantom equity)
      const dec = await tx.paperAccount.updateMany({
        where: { id: account.id, cashBalance: { gte: allocatedUsd } },
        data: { cashBalance: { decrement: allocatedUsd } },
      });
      if (dec.count === 0) {
        throw new Error("Saldo disponible insuficiente para abrir esta posición.");
      }

      return tx.paperPosition.create({
        data: {
          accountId: account.id,
          signalKey: input.signalKey ?? null,
          symbol,
          market: input.market,
          timeframe: input.timeframe,
          patternId: input.patternId,
          patternName: input.patternName,
          side: input.side,
          status: "OPEN",
          entryPrice: fill.filledPrice,
          currentPrice: fill.filledPrice,
          stopLoss: input.stopLoss,
          takeProfit: input.takeProfit,
          quantity,
          leverage: effectiveLev,
          liquidationPrice,
          priceVenue: input.priceVenue ?? defaultVenue,
          signalScore: input.signalScore ?? 0,
          notionalUsd,
          allocatedUsd,
          entryFeeUsd,
          unrealizedPnlUsd: val.unrealizedPnlUsd,
          unrealizedPnlPct: val.unrealizedPnlPct,
          sourceWinRatePct: input.sourceWinRatePct ?? 0,
          sourceWilsonPct: input.sourceWilsonPct ?? 0,
        },
      });
    },
    { maxWait: 10_000, timeout: 15_000 },
  );

  await computeCurrentEquityAndRecordSnapshot(accountId, true);
  return created;
}

export async function closePaperPosition(
  positionId: string,
  exitPrice: number,
  closeReason: CloseReason,
) {
  const existing = await prisma.paperPosition.findUnique({ where: { id: positionId } });
  if (!existing || existing.status !== "OPEN") {
    throw new Error("La posición no existe o ya fue cerrada.");
  }

  const broker = getActiveBroker("PAPER");
  const updated = await prisma.$transaction(
    async (tx) => {
      // Lock account row first
      const account = await tx.paperAccount.update({
        where: { id: existing.accountId },
        data: { updatedAt: new Date() },
      });

      const pos = await tx.paperPosition.findUnique({ where: { id: positionId } });
      if (!pos || pos.status !== "OPEN") {
        throw new Error("La posición ya fue cerrada.");
      }

      const fill = await broker.closeOrder(
        pos.symbol,
        pos.side as "LONG" | "SHORT",
        pos.quantity,
        exitPrice,
      );

      const feeRate = account.feePct / 100;
      const grossPnl =
        pos.side === "LONG"
          ? (fill.filledPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - fill.filledPrice) * pos.quantity;
      const exitFeeUsd = pos.quantity * fill.filledPrice * feeRate;
      const rawRealized =
        closeReason === "LIQUIDATED"
          ? -pos.allocatedUsd
          : grossPnl - pos.entryFeeUsd - exitFeeUsd;
      const realizedPnlUsd = Math.max(-pos.allocatedUsd, rawRealized);
      const realizedPnlPct =
        pos.allocatedUsd > 0 ? (realizedPnlUsd / pos.allocatedUsd) * 100 : 0;
      const returnedCash =
        Math.round(Math.max(0, pos.allocatedUsd + realizedPnlUsd) * 100) / 100;

      // Atomic conditional status transition prevents double-closing / double-refunding
      const closed = await tx.paperPosition.updateMany({
        where: { id: pos.id, status: "OPEN" },
        data: {
          status: "CLOSED",
          currentPrice: fill.filledPrice,
          exitPrice: fill.filledPrice,
          exitFeeUsd,
          unrealizedPnlUsd: 0,
          unrealizedPnlPct: 0,
          realizedPnlUsd: Math.round(realizedPnlUsd * 100) / 100,
          realizedPnlPct: Math.round(realizedPnlPct * 100) / 100,
          closeReason,
          closedAt: new Date(),
        },
      });
      if (closed.count === 0) {
        throw new Error("La posición ya fue cerrada.");
      }

      await tx.paperAccount.update({
        where: { id: account.id },
        data: { cashBalance: { increment: returnedCash } },
      });

      return tx.paperPosition.findUniqueOrThrow({ where: { id: pos.id } });
    },
    { maxWait: 10_000, timeout: 15_000 },
  );

  await computeCurrentEquityAndRecordSnapshot(existing.accountId, true);
  return updated;
}

export async function syncPaperPortfolio(options: {
  accountId?: string;
  syncPrices?: boolean;
  forceSnapshot?: boolean;
} = {}): Promise<PaperPortfolioState> {
  const accountId = options.accountId ?? DEFAULT_ACCOUNT_ID;
  const syncPrices = options.syncPrices ?? true;
  let account = await ensurePaperAccount(accountId);

  let openRows = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "OPEN" },
    orderBy: { openedAt: "desc" },
  });

  if (syncPrices && openRows.length > 0) {
    const liveQuotes = await fetchLivePricesWithVenue(
      openRows.map((p) => ({ symbol: p.symbol, market: p.market as MarketType })),
    );

    const rolled = await checkAndRolloverPortfolioYear(account.id, liveQuotes);
    if (rolled) {
      account = await ensurePaperAccount(account.id);
      openRows = [];
    } else {
      let anyClosed = false;
      for (const pos of openRows) {
        const quote = liveQuotes[pos.symbol.toUpperCase()];
        if (!quote || quote.price <= 0) continue;

        const trigger = checkStopTakeProfitHit({
          side: pos.side as "LONG" | "SHORT",
          markPrice: quote.price,
          stopLoss: pos.stopLoss,
          takeProfit: pos.takeProfit,
          liquidationPrice: pos.liquidationPrice,
        });

        if (trigger.hit) {
          await closePaperPosition(pos.id, trigger.fillPrice, trigger.hit);
          anyClosed = true;
        } else {
          const val = computePositionValuation({
            side: pos.side as "LONG" | "SHORT",
            entryPrice: pos.entryPrice,
            markPrice: quote.price,
            quantity: pos.quantity,
            allocatedUsd: pos.allocatedUsd,
            entryFeeUsd: pos.entryFeeUsd,
            feePct: account.feePct,
          });

          await prisma.paperPosition.update({
            where: { id: pos.id },
            data: {
              currentPrice: quote.price,
              priceVenue: quote.venue,
              unrealizedPnlUsd: val.unrealizedPnlUsd,
              unrealizedPnlPct: val.unrealizedPnlPct,
            },
          });
        }
      }

      if (anyClosed) {
        account = await ensurePaperAccount(account.id);
      }
      openRows = await prisma.paperPosition.findMany({
        where: { accountId: account.id, status: "OPEN" },
        orderBy: { openedAt: "desc" },
      });

      await computeCurrentEquityAndRecordSnapshot(account.id, options.forceSnapshot ?? false);
    }
  } else {
    const rolled = await checkAndRolloverPortfolioYear(account.id);
    if (rolled) {
      account = await ensurePaperAccount(account.id);
      openRows = [];
    }
  }

  const [closedRows, snapshotRows, decisionRows, annualRows] = await Promise.all([
    prisma.paperPosition.findMany({
      where: { accountId: account.id, status: "CLOSED" },
      orderBy: { closedAt: "desc" },
      take: 100,
    }),
    prisma.paperEquitySnapshot.findMany({
      where: { accountId: account.id },
      orderBy: { recordedAt: "asc" },
      take: 400,
    }),
    prisma.portfolioDecisionLog.findMany({
      where: { accountId: account.id },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.portfolioAnnualResult.findMany({
      where: { accountId: account.id },
      orderBy: { year: "desc" },
    }),
  ]);

  let investedValue = 0;
  let totalNotionalUsd = 0;
  let unrealizedPnlUsd = 0;
  for (const p of openRows) {
    investedValue += Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);
    totalNotionalUsd += p.notionalUsd;
    unrealizedPnlUsd += p.unrealizedPnlUsd;
  }

  let realizedPnlUsd = 0;
  let grossProfitUsd = 0;
  let grossLossUsd = 0;
  let winsCount = 0;
  let lossesCount = 0;
  for (const c of closedRows) {
    const rp = c.realizedPnlUsd ?? 0;
    realizedPnlUsd += rp;
    if (rp > 0) {
      winsCount++;
      grossProfitUsd += rp;
    } else if (rp < 0) {
      lossesCount++;
      grossLossUsd += Math.abs(rp);
    }
  }

  let peakEquity = account.initialBalance;
  let maxDrawdownPct = 0;
  for (const s of snapshotRows) {
    if (s.equityUsd > peakEquity) peakEquity = s.equityUsd;
    const ddPct = peakEquity > 0 ? ((peakEquity - s.equityUsd) / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
  }

  const equityUsd = Math.round((account.cashBalance + investedValue) * 100) / 100;
  const totalReturnUsd = Math.round((equityUsd - account.initialBalance) * 100) / 100;
  const totalReturnPct =
    account.initialBalance > 0
      ? Math.round((totalReturnUsd / account.initialBalance) * 10000) / 100
      : 0;
  const closedCount = closedRows.length;
  const winRatePct =
    closedCount > 0 ? Math.round((winsCount / closedCount) * 1000) / 10 : 0;
  const profitFactor =
    grossLossUsd > 0
      ? Math.round((grossProfitUsd / grossLossUsd) * 100) / 100
      : grossProfitUsd > 0
        ? 999
        : 0;
  const expectancyUsd =
    closedCount > 0 ? Math.round((realizedPnlUsd / closedCount) * 100) / 100 : 0;

  return {
    account: {
      id: account.id,
      name: account.name,
      description: account.description,
      category: account.category,
      riskProfile: account.riskProfile,
      isPreset: account.isPreset,
      symbols: parseSymbolsJson(account.symbolsJson),
      allowShorts: account.allowShorts,
      cycleYear: account.cycleYear,
      cycleStartedAt: account.cycleStartedAt.toISOString(),
      yearStartEquity: account.yearStartEquity,
      lastDecisionAt: account.lastDecisionAt ? account.lastDecisionAt.toISOString() : null,
      lastDecisionSummary: account.lastDecisionSummary,
      initialBalance: account.initialBalance,
      cashBalance: account.cashBalance,
      autoFollowEnabled: account.autoFollowEnabled,
      allocationPct: account.allocationPct,
      maxOpenPositions: account.maxOpenPositions,
      feePct: account.feePct,
      maxLeverage: account.maxLeverage,
      autoLeverage: account.autoLeverage,
      executionMode: account.executionMode,
    },
    summary: {
      equityUsd,
      cashUsd: Math.round(account.cashBalance * 100) / 100,
      investedUsd: Math.round(investedValue * 100) / 100,
      totalNotionalUsd: Math.round(totalNotionalUsd * 100) / 100,
      unrealizedPnlUsd: Math.round(unrealizedPnlUsd * 100) / 100,
      realizedPnlUsd: Math.round(realizedPnlUsd * 100) / 100,
      totalReturnUsd,
      totalReturnPct,
      openCount: openRows.length,
      closedCount,
      winsCount,
      lossesCount,
      winRatePct,
      profitFactor,
      maxDrawdownPct: Math.round(maxDrawdownPct * 100) / 100,
      expectancyUsd,
    },
    openPositions: openRows.map((p) => ({
      id: p.id,
      symbol: p.symbol,
      market: p.market,
      timeframe: p.timeframe,
      patternId: p.patternId,
      patternName: p.patternName,
      side: p.side,
      leverage: p.leverage,
      liquidationPrice: p.liquidationPrice,
      priceVenue: p.priceVenue,
      signalScore: p.signalScore,
      entryPrice: p.entryPrice,
      currentPrice: p.currentPrice,
      stopLoss: p.stopLoss,
      takeProfit: p.takeProfit,
      quantity: p.quantity,
      notionalUsd: p.notionalUsd,
      allocatedUsd: p.allocatedUsd,
      unrealizedPnlUsd: p.unrealizedPnlUsd,
      unrealizedPnlPct: p.unrealizedPnlPct,
      sourceWinRatePct: p.sourceWinRatePct,
      sourceWilsonPct: p.sourceWilsonPct,
      openedAt: p.openedAt.toISOString(),
    })),
    closedPositions: closedRows.map((c) => ({
      id: c.id,
      symbol: c.symbol,
      market: c.market,
      timeframe: c.timeframe,
      patternId: c.patternId,
      patternName: c.patternName,
      side: c.side,
      leverage: c.leverage,
      priceVenue: c.priceVenue,
      entryPrice: c.entryPrice,
      exitPrice: c.exitPrice ?? c.currentPrice,
      stopLoss: c.stopLoss,
      takeProfit: c.takeProfit,
      allocatedUsd: c.allocatedUsd,
      notionalUsd: c.notionalUsd,
      realizedPnlUsd: c.realizedPnlUsd ?? 0,
      realizedPnlPct: c.realizedPnlPct ?? 0,
      closeReason: c.closeReason ?? "MANUAL",
      sourceWinRatePct: c.sourceWinRatePct,
      openedAt: c.openedAt.toISOString(),
      closedAt: (c.closedAt ?? c.updatedAt).toISOString(),
    })),
    snapshots: snapshotRows.map((s) => ({
      time: Math.floor(s.recordedAt.getTime() / 1000),
      equityUsd: s.equityUsd,
      cashUsd: s.cashUsd,
      unrealizedPnlUsd: s.unrealizedPnlUsd,
      openPositions: s.openPositions,
    })),
    decisions: decisionRows.map((d) => ({
      id: d.id,
      action: d.action,
      symbol: d.symbol,
      side: d.side,
      reason: d.reason,
      equityUsd: d.equityUsd,
      createdAt: d.createdAt.toISOString(),
    })),
    annualResults: annualRows.map((r) => ({
      id: r.id,
      accountId: r.accountId,
      year: r.year,
      startEquity: r.startEquity,
      endEquity: r.endEquity,
      returnUsd: r.returnUsd,
      returnPct: r.returnPct,
      totalTrades: r.totalTrades,
      winRatePct: r.winRatePct,
      profitFactor: r.profitFactor,
      maxDrawdownPct: r.maxDrawdownPct,
      closedAt: r.closedAt.toISOString(),
    })),
    syncedAt: new Date().toISOString(),
  };
}

export async function syncAllPortfolios(
  options: { syncPrices?: boolean } = {},
): Promise<PortfoliosLeaderboardResponse> {
  const syncPrices = options.syncPrices ?? true;
  await ensurePresetPortfolios();

  const accounts = await prisma.paperAccount.findMany({
    orderBy: [{ isPreset: "desc" }, { createdAt: "asc" }],
  });

  const allOpen = await prisma.paperPosition.findMany({
    where: { status: "OPEN" },
  });

  let liveQuotes: Record<string, { price: number; venue: string }> = {};
  if (syncPrices && allOpen.length > 0) {
    const uniqueBySymbol = new Map<string, MarketType>();
    for (const p of allOpen) {
      uniqueBySymbol.set(p.symbol.toUpperCase(), p.market as MarketType);
    }
    const fetched = await fetchLivePricesWithVenue(
      Array.from(uniqueBySymbol.entries()).map(([symbol, market]) => ({ symbol, market })),
    );
    liveQuotes = fetched;

    const feeByAccount = new Map(accounts.map((a) => [a.id, a.feePct]));

    for (const pos of allOpen) {
      const quote = fetched[pos.symbol.toUpperCase()];
      if (!quote || quote.price <= 0) continue;

      const trigger = checkStopTakeProfitHit({
        side: pos.side as "LONG" | "SHORT",
        markPrice: quote.price,
        stopLoss: pos.stopLoss,
        takeProfit: pos.takeProfit,
        liquidationPrice: pos.liquidationPrice,
      });

      if (trigger.hit) {
        await closePaperPosition(pos.id, trigger.fillPrice, trigger.hit);
      } else {
        const val = computePositionValuation({
          side: pos.side as "LONG" | "SHORT",
          entryPrice: pos.entryPrice,
          markPrice: quote.price,
          quantity: pos.quantity,
          allocatedUsd: pos.allocatedUsd,
          entryFeeUsd: pos.entryFeeUsd,
          feePct: feeByAccount.get(pos.accountId) ?? 0.1,
        });

        await prisma.paperPosition.update({
          where: { id: pos.id },
          data: {
            currentPrice: quote.price,
            priceVenue: quote.venue,
            unrealizedPnlUsd: val.unrealizedPnlUsd,
            unrealizedPnlPct: val.unrealizedPnlPct,
          },
        });
      }
    }

    for (const acc of accounts) {
      await checkAndRolloverPortfolioYear(acc.id, liveQuotes);
      await computeCurrentEquityAndRecordSnapshot(acc.id, false);
    }
  } else {
    for (const acc of accounts) {
      await checkAndRolloverPortfolioYear(acc.id);
    }
  }

  const [freshAccounts, openRows, closedRows, allSnapshots, annualRows] = await Promise.all([
    prisma.paperAccount.findMany({
      orderBy: [{ isPreset: "desc" }, { createdAt: "asc" }],
    }),
    prisma.paperPosition.findMany({
      where: { status: "OPEN" },
      orderBy: { openedAt: "desc" },
    }),
    prisma.paperPosition.findMany({
      where: { status: "CLOSED" },
      orderBy: { closedAt: "desc" },
    }),
    prisma.paperEquitySnapshot.findMany({
      orderBy: { recordedAt: "asc" },
      take: 2500,
    }),
    prisma.portfolioAnnualResult.findMany({
      orderBy: [{ year: "desc" }, { returnPct: "desc" }],
    }),
  ]);

  const accountMap = new Map(freshAccounts.map((a) => [a.id, a]));
  const openByAcc = new Map<string, typeof openRows>();
  const closedByAcc = new Map<string, typeof closedRows>();
  const snapsByAcc = new Map<string, typeof allSnapshots>();

  for (const r of openRows) {
    const arr = openByAcc.get(r.accountId) ?? [];
    arr.push(r);
    openByAcc.set(r.accountId, arr);
  }
  for (const r of closedRows) {
    const arr = closedByAcc.get(r.accountId) ?? [];
    arr.push(r);
    closedByAcc.set(r.accountId, arr);
  }
  for (const r of allSnapshots) {
    const arr = snapsByAcc.get(r.accountId) ?? [];
    arr.push(r);
    snapsByAcc.set(r.accountId, arr);
  }

  const portfolios: PortfolioLeaderboardCard[] = freshAccounts.map((acc) => {
    const oList = openByAcc.get(acc.id) ?? [];
    const cList = closedByAcc.get(acc.id) ?? [];
    const sList = snapsByAcc.get(acc.id) ?? [];

    let invested = 0;
    let unrealized = 0;
    for (const p of oList) {
      invested += Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);
      unrealized += p.unrealizedPnlUsd;
    }

    let realized = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let wins = 0;
    for (const c of cList) {
      const rp = c.realizedPnlUsd ?? 0;
      realized += rp;
      if (rp > 0) {
        wins++;
        grossProfit += rp;
      } else if (rp < 0) {
        grossLoss += Math.abs(rp);
      }
    }

    let peak = acc.initialBalance;
    let maxDD = 0;
    for (const s of sList) {
      if (s.equityUsd > peak) peak = s.equityUsd;
      const dd = peak > 0 ? ((peak - s.equityUsd) / peak) * 100 : 0;
      if (dd > maxDD) maxDD = dd;
    }

    const equityUsd = Math.round((acc.cashBalance + invested) * 100) / 100;
    const totalReturnUsd = Math.round((equityUsd - acc.initialBalance) * 100) / 100;
    const totalReturnPct =
      acc.initialBalance > 0
        ? Math.round((totalReturnUsd / acc.initialBalance) * 10000) / 100
        : 0;
    const closedCount = cList.length;
    const winRatePct = closedCount > 0 ? Math.round((wins / closedCount) * 1000) / 10 : 0;
    const profitFactor =
      grossLoss > 0
        ? Math.round((grossProfit / grossLoss) * 100) / 100
        : grossProfit > 0
          ? 999
          : 0;

    const tail = sList.slice(-24).map((s) => Number(s.equityUsd.toFixed(2)));
    const sparkline = tail.length >= 2 ? tail : [acc.initialBalance, equityUsd];

    return {
      id: acc.id,
      name: acc.name,
      description: acc.description,
      category: acc.category,
      riskProfile: acc.riskProfile,
      isPreset: acc.isPreset,
      symbols: parseSymbolsJson(acc.symbolsJson),
      allowShorts: acc.allowShorts,
      autoFollowEnabled: acc.autoFollowEnabled,
      maxLeverage: acc.maxLeverage,
      allocationPct: acc.allocationPct,
      maxOpenPositions: acc.maxOpenPositions,
      cycleYear: acc.cycleYear,
      lastDecisionAt: acc.lastDecisionAt ? acc.lastDecisionAt.toISOString() : null,
      lastDecisionSummary: acc.lastDecisionSummary,
      summary: {
        equityUsd,
        initialBalance: acc.initialBalance,
        totalReturnUsd,
        totalReturnPct,
        unrealizedPnlUsd: Math.round(unrealized * 100) / 100,
        realizedPnlUsd: Math.round(realized * 100) / 100,
        openCount: oList.length,
        closedCount,
        winRatePct,
        profitFactor,
        maxDrawdownPct: Math.round(maxDD * 100) / 100,
      },
      openSymbols: oList.map((p) => p.symbol),
      sparkline,
    };
  });

  portfolios.sort((a, b) => {
    if (b.summary.totalReturnPct !== a.summary.totalReturnPct) {
      return b.summary.totalReturnPct - a.summary.totalReturnPct;
    }
    return b.summary.equityUsd - a.summary.equityUsd;
  });

  const annualHistory: PortfolioAnnualResultDTO[] = annualRows.map((r) => {
    const acc = accountMap.get(r.accountId);
    return {
      id: r.id,
      accountId: r.accountId,
      accountName: acc?.name ?? r.accountId,
      category: acc?.category ?? "MULTI",
      year: r.year,
      startEquity: r.startEquity,
      endEquity: r.endEquity,
      returnUsd: r.returnUsd,
      returnPct: r.returnPct,
      totalTrades: r.totalTrades,
      winRatePct: r.winRatePct,
      profitFactor: r.profitFactor,
      maxDrawdownPct: r.maxDrawdownPct,
      closedAt: r.closedAt.toISOString(),
    };
  });

  return {
    cycle: getAnnualCycleProgress(),
    portfolios,
    annualHistory,
    syncedAt: new Date().toISOString(),
  };
}

export interface CreateCustomPortfolioInput {
  name: string;
  description?: string;
  category: PortfolioCategory;
  riskProfile: RiskProfile;
  symbols: string[];
  initialBalance?: number;
  maxLeverage?: number;
  allowShorts?: boolean;
  allocationPct?: number;
  maxOpenPositions?: number;
}

export async function createCustomPortfolio(input: CreateCustomPortfolioInput) {
  await ensureSqliteWal();
  const cleanSymbols = Array.from(
    new Set(
      input.symbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0 && s.length <= 20),
    ),
  );
  if (cleanSymbols.length === 0) {
    throw new Error("Elegí al menos 1 activo para crear la cartera.");
  }

  const initialBalance = input.initialBalance ?? 10000;
  const id = `custom-${randomUUID().slice(0, 8)}`;
  const currentYear = new Date().getUTCFullYear();

  const created = await prisma.paperAccount.create({
    data: {
      id,
      name: input.name.trim(),
      description:
        input.description?.trim() ||
        `Cartera personalizada de ${cleanSymbols.length} activos con gestión autónoma 24/7.`,
      category: input.category,
      riskProfile: input.riskProfile,
      isPreset: false,
      symbolsJson: JSON.stringify(cleanSymbols),
      allowShorts: input.allowShorts ?? input.riskProfile !== "CONSERVADOR",
      cycleYear: currentYear,
      cycleStartedAt: new Date(),
      yearStartEquity: initialBalance,
      initialBalance,
      cashBalance: initialBalance,
      autoFollowEnabled: true,
      allocationPct: input.allocationPct ?? Math.min(25, Math.max(10, Math.floor(95 / Math.min(cleanSymbols.length, 5)))),
      maxOpenPositions: input.maxOpenPositions ?? Math.min(5, Math.max(2, cleanSymbols.length)),
      feePct: 0.1,
      maxLeverage: input.maxLeverage ?? (input.riskProfile === "CONSERVADOR" ? 1 : input.riskProfile === "MODERADO" ? 3 : 5),
      autoLeverage: (input.maxLeverage ?? 1) > 1,
      executionMode: "PAPER",
      lastDecisionAt: new Date(),
      lastDecisionSummary: "Cartera creada — ejecutando evaluación inicial 24/7.",
    },
  });

  // Ensure all user-selected symbols are tracked in the 24/7 Radar watchlist
  for (const sym of cleanSymbols) {
    const market = inferSymbolMarket(sym);
    await prisma.radarWatchlistItem.upsert({
      where: { symbol_market: { symbol: sym, market } },
      update: { enabled: true },
      create: { symbol: sym, market, enabled: true },
    });
  }

  await prisma.paperEquitySnapshot.create({
    data: {
      accountId: id,
      equityUsd: initialBalance,
      cashUsd: initialBalance,
      unrealizedPnlUsd: 0,
      openPositions: 0,
    },
  });

  await prisma.portfolioDecisionLog.create({
    data: {
      accountId: id,
      action: "HOLD",
      reason: "Cartera creada y activada en modo autónomo 24/7.",
      equityUsd: initialBalance,
    },
  });

  return created;
}

export async function deleteCustomPortfolio(accountId: string): Promise<void> {
  const account = await prisma.paperAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new Error("La cartera no existe.");
  }
  if (account.isPreset) {
    throw new Error("Las carteras principales no se pueden eliminar.");
  }
  await prisma.paperAccount.delete({ where: { id: accountId } });
}

export async function autoFollowSignals(
  signals: RadarSignal[],
  accountId = DEFAULT_ACCOUNT_ID,
): Promise<{ openedCount: number; openedSymbols: string[] }> {
  const account = await ensurePaperAccount(accountId);
  if (!account.autoFollowEnabled || signals.length === 0) {
    return { openedCount: 0, openedSymbols: [] };
  }

  const ranked = signals.slice().sort((a, b) => {
    if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
    return b.wilsonWinRatePct - a.wilsonWinRatePct;
  });

  const openedSymbols: string[] = [];
  for (const sig of ranked) {
    try {
      await openPaperPosition(
        {
          signalKey: sig.signalKey,
          symbol: sig.symbol,
          market: sig.market,
          timeframe: sig.timeframe,
          patternId: sig.patternId,
          patternName: sig.patternName,
          side: sig.side,
          entryPrice: sig.currentPrice,
          stopLoss: sig.stopLoss,
          takeProfit: sig.takeProfit,
          leverage: sig.recommendedLeverage,
          signalScore: sig.signalScore,
          priceVenue: sig.liveVenue,
          sourceWinRatePct: sig.winRatePct,
          sourceWilsonPct: sig.wilsonWinRatePct,
        },
        account.id,
      );
      openedSymbols.push(`${sig.symbol} x${sig.recommendedLeverage}`);
    } catch {
      // Skip duplicates, max positions, or insufficient margin gracefully
    }
  }

  return { openedCount: openedSymbols.length, openedSymbols };
}

export async function updatePaperSettings(
  patch: {
    autoFollowEnabled?: boolean;
    allocationPct?: number;
    maxOpenPositions?: number;
    feePct?: number;
    maxLeverage?: number;
    autoLeverage?: boolean;
    allowShorts?: boolean;
    name?: string;
    description?: string;
    riskProfile?: RiskProfile;
    symbols?: string[];
  },
  accountId = DEFAULT_ACCOUNT_ID,
) {
  const account = await ensurePaperAccount(accountId);
  return prisma.paperAccount.update({
    where: { id: account.id },
    data: {
      ...(patch.autoFollowEnabled !== undefined
        ? { autoFollowEnabled: patch.autoFollowEnabled }
        : {}),
      ...(patch.allocationPct !== undefined ? { allocationPct: patch.allocationPct } : {}),
      ...(patch.maxOpenPositions !== undefined
        ? { maxOpenPositions: patch.maxOpenPositions }
        : {}),
      ...(patch.feePct !== undefined ? { feePct: patch.feePct } : {}),
      ...(patch.maxLeverage !== undefined ? { maxLeverage: patch.maxLeverage } : {}),
      ...(patch.autoLeverage !== undefined ? { autoLeverage: patch.autoLeverage } : {}),
      ...(patch.allowShorts !== undefined ? { allowShorts: patch.allowShorts } : {}),
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.riskProfile !== undefined ? { riskProfile: patch.riskProfile } : {}),
      ...(patch.symbols !== undefined
        ? {
            symbolsJson: JSON.stringify(
              Array.from(new Set(patch.symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))),
            ),
          }
        : {}),
    },
  });
}

export async function resetPaperAccount(
  initialBalance = 10000,
  accountId = DEFAULT_ACCOUNT_ID,
): Promise<PaperPortfolioState> {
  await ensurePaperAccount(accountId);
  await prisma.paperPosition.deleteMany({ where: { accountId } });
  await prisma.paperEquitySnapshot.deleteMany({ where: { accountId } });
  await prisma.portfolioDecisionLog.deleteMany({ where: { accountId } });
  await prisma.paperAccount.update({
    where: { id: accountId },
    data: {
      initialBalance,
      yearStartEquity: initialBalance,
      cashBalance: initialBalance,
      lastDecisionAt: new Date(),
      lastDecisionSummary: `Cartera reiniciada a $${initialBalance.toLocaleString("en-US")}.`,
    },
  });
  await prisma.paperEquitySnapshot.create({
    data: {
      accountId,
      equityUsd: initialBalance,
      cashUsd: initialBalance,
      unrealizedPnlUsd: 0,
      openPositions: 0,
    },
  });
  await prisma.portfolioDecisionLog.create({
    data: {
      accountId,
      action: "HOLD",
      reason: `Reinicio manual del capital a $${initialBalance.toLocaleString("en-US")}.`,
      equityUsd: initialBalance,
    },
  });

  return syncPaperPortfolio({ accountId, syncPrices: false });
}
