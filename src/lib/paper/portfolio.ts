import { ensureSqliteWal, prisma } from "@/lib/db";
import { RadarSignal } from "@/lib/radar/evaluator";
import { MarketType } from "@/lib/types";
import { getActiveBroker } from "./broker";
import { fetchLivePricesWithVenue } from "./prices";

export const DEFAULT_ACCOUNT_ID = "default";
const SNAPSHOT_MIN_INTERVAL_MS = 5 * 60_000;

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

export interface PaperPortfolioState {
  account: {
    id: string;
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
  syncedAt: string;
}

export async function ensurePaperAccount() {
  await ensureSqliteWal();
  let account = await prisma.paperAccount.findUnique({
    where: { id: DEFAULT_ACCOUNT_ID },
  });

  if (!account) {
    account = await prisma.paperAccount.create({
      data: {
        id: DEFAULT_ACCOUNT_ID,
        initialBalance: 10000,
        cashBalance: 10000,
        autoFollowEnabled: true,
        allocationPct: 10,
        maxOpenPositions: 5,
        feePct: 0.1,
        maxLeverage: 10,
        autoLeverage: true,
        executionMode: "PAPER",
      },
    });

    await prisma.paperEquitySnapshot.create({
      data: {
        accountId: account.id,
        equityUsd: 10000,
        cashUsd: 10000,
        unrealizedPnlUsd: 0,
        openPositions: 0,
      },
    });
  }

  return account;
}

async function computeCurrentEquityAndRecordSnapshot(force = false): Promise<void> {
  const account = await ensurePaperAccount();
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
      return;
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

export async function openPaperPosition(input: OpenPaperPositionInput) {
  const account = await ensurePaperAccount();
  const symbol = input.symbol.trim().toUpperCase();

  if (input.signalKey) {
    const dupKey = await prisma.paperPosition.findUnique({
      where: { signalKey: input.signalKey },
    });
    if (dupKey) {
      throw new Error("Esta señal ya fue operada anteriormente en la Cartera Demo.");
    }
  }

  const openPositions = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "OPEN" },
  });

  if (openPositions.some((p) => p.symbol === symbol)) {
    throw new Error(`Ya tenés una posición abierta en ${symbol}.`);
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
  const allocatedUsd = Math.min(account.cashBalance, targetMargin);

  if (allocatedUsd < 20) {
    throw new Error("Saldo disponible insuficiente para abrir una nueva posición demo.");
  }

  const requestedLev = account.autoLeverage ? (input.leverage ?? 2) : account.maxLeverage;
  const effectiveLev = Math.max(2, Math.min(account.maxLeverage, Math.round(requestedLev)));
  const notionalUsd = allocatedUsd * effectiveLev;
  const feeRate = account.feePct / 100;
  const entryFeeUsd = notionalUsd * feeRate;
  const quantity = notionalUsd / input.entryPrice;
  const liquidationPrice = computeLiquidationPrice(input.side, input.entryPrice, effectiveLev);

  const broker = getActiveBroker("PAPER");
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

  const defaultVenue =
    input.market === "CRYPTO" ? "BINANCE_24_7" : "HYPERLIQUID_24_7";

  const created = await prisma.paperPosition.create({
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

  await prisma.paperAccount.update({
    where: { id: account.id },
    data: {
      cashBalance: Math.max(0, Math.round((account.cashBalance - allocatedUsd) * 100) / 100),
    },
  });

  await computeCurrentEquityAndRecordSnapshot(true);
  return created;
}

export async function closePaperPosition(
  positionId: string,
  exitPrice: number,
  closeReason: "TP" | "SL" | "LIQUIDATED" | "MANUAL",
) {
  const account = await ensurePaperAccount();
  const pos = await prisma.paperPosition.findUnique({ where: { id: positionId } });
  if (!pos || pos.status !== "OPEN") {
    throw new Error("La posición no existe o ya fue cerrada.");
  }

  const broker = getActiveBroker("PAPER");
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
    closeReason === "LIQUIDATED" ? -pos.allocatedUsd : grossPnl - pos.entryFeeUsd - exitFeeUsd;
  const realizedPnlUsd = Math.max(-pos.allocatedUsd, rawRealized);
  const realizedPnlPct = pos.allocatedUsd > 0 ? (realizedPnlUsd / pos.allocatedUsd) * 100 : 0;
  const returnedCash = Math.max(0, pos.allocatedUsd + realizedPnlUsd);

  const updated = await prisma.paperPosition.update({
    where: { id: pos.id },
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

  await prisma.paperAccount.update({
    where: { id: account.id },
    data: {
      cashBalance: Math.round((account.cashBalance + returnedCash) * 100) / 100,
    },
  });

  await computeCurrentEquityAndRecordSnapshot(true);
  return updated;
}

export async function syncPaperPortfolio(options: {
  syncPrices?: boolean;
  forceSnapshot?: boolean;
} = {}): Promise<PaperPortfolioState> {
  const syncPrices = options.syncPrices ?? true;
  let account = await ensurePaperAccount();

  let openRows = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "OPEN" },
    orderBy: { openedAt: "desc" },
  });

  if (syncPrices && openRows.length > 0) {
    const liveQuotes = await fetchLivePricesWithVenue(
      openRows.map((p) => ({ symbol: p.symbol, market: p.market as MarketType })),
    );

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
      account = await ensurePaperAccount();
    }
    openRows = await prisma.paperPosition.findMany({
      where: { accountId: account.id, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    });

    await computeCurrentEquityAndRecordSnapshot(options.forceSnapshot ?? false);
  }

  const closedRows = await prisma.paperPosition.findMany({
    where: { accountId: account.id, status: "CLOSED" },
    orderBy: { closedAt: "desc" },
    take: 100,
  });

  const snapshotRows = await prisma.paperEquitySnapshot.findMany({
    where: { accountId: account.id },
    orderBy: { recordedAt: "asc" },
    take: 400,
  });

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
    syncedAt: new Date().toISOString(),
  };
}

export async function autoFollowSignals(
  signals: RadarSignal[],
): Promise<{ openedCount: number; openedSymbols: string[] }> {
  const account = await ensurePaperAccount();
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
      await openPaperPosition({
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
      });
      openedSymbols.push(`${sig.symbol} x${sig.recommendedLeverage}`);
    } catch {
      // Skip duplicates, max positions, or insufficient margin gracefully
    }
  }

  return { openedCount: openedSymbols.length, openedSymbols };
}

export async function updatePaperSettings(patch: {
  autoFollowEnabled?: boolean;
  allocationPct?: number;
  maxOpenPositions?: number;
  feePct?: number;
  maxLeverage?: number;
  autoLeverage?: boolean;
}) {
  const account = await ensurePaperAccount();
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
    },
  });
}

export async function resetPaperAccount(initialBalance = 10000): Promise<PaperPortfolioState> {
  await ensurePaperAccount();
  await prisma.paperPosition.deleteMany({ where: { accountId: DEFAULT_ACCOUNT_ID } });
  await prisma.paperEquitySnapshot.deleteMany({ where: { accountId: DEFAULT_ACCOUNT_ID } });
  await prisma.paperAccount.update({
    where: { id: DEFAULT_ACCOUNT_ID },
    data: {
      initialBalance,
      cashBalance: initialBalance,
    },
  });
  await prisma.paperEquitySnapshot.create({
    data: {
      accountId: DEFAULT_ACCOUNT_ID,
      equityUsd: initialBalance,
      cashUsd: initialBalance,
      unrealizedPnlUsd: 0,
      openPositions: 0,
    },
  });

  return syncPaperPortfolio({ syncPrices: false });
}
