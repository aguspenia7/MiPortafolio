import { getAssetProfile } from "@/lib/portfolio/fundamentals";

export type NotificationKind = "BUY" | "SELL" | "ROTATE" | "HOLD" | "ROLLOVER";

export interface PortfolioNotificationItem {
  id: string;
  accountId: string;
  accountName: string;
  isPreset: boolean;
  kind: NotificationKind;
  symbol: string | null;
  companyName: string | null;
  title: string;
  quantity: number | null;
  priceUsd: number | null;
  amountUsd: number | null;
  pnlUsd: number | null;
  pnlPct: number | null;
  detail: string;
  createdAt: string;
}

export function formatRelativeTimeEs(iso: string, nowMs = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "Reciente";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "hace instantes";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `hace ${diffHrs} h`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return "hace 1 día";
  if (diffDays < 30) return `hace ${diffDays} días`;
  return new Date(ts).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: diffDays >= 365 ? "numeric" : undefined,
  });
}

export function formatShareQty(qty: number, symbol?: string | null): string {
  if (!Number.isFinite(qty) || qty <= 0) return "";
  const cleanSym = symbol?.trim().toUpperCase() ?? "";
  const isCrypto = cleanSym.endsWith("USDT") || cleanSym.endsWith("USDC");
  const unit = isCrypto ? cleanSym.replace(/USDT$|USDC$/, "") : "acc.";

  let formatted: string;
  if (qty >= 100) {
    formatted = qty.toLocaleString("en-US", { maximumFractionDigits: 0 });
  } else if (qty >= 10) {
    formatted = qty.toLocaleString("en-US", { maximumFractionDigits: 1 });
  } else if (qty >= 1) {
    formatted = qty.toLocaleString("en-US", { maximumFractionDigits: 2 });
  } else {
    formatted = qty.toLocaleString("en-US", { maximumFractionDigits: 4 });
  }
  return `${formatted} ${unit}`;
}

export function buildPortfolioNotifications(params: {
  accountId: string;
  accountName: string;
  isPreset: boolean;
  openPositions: Array<{
    id: string;
    symbol: string;
    quantity: number;
    entryPrice: number;
    allocatedUsd: number;
    patternName?: string;
    openedAt: string;
  }>;
  closedPositions: Array<{
    id: string;
    symbol: string;
    quantity?: number;
    entryPrice: number;
    exitPrice: number;
    allocatedUsd: number;
    realizedPnlUsd: number;
    realizedPnlPct: number;
    closeReason: string;
    patternName?: string;
    openedAt: string;
    closedAt: string;
  }>;
  decisions: Array<{
    id: string;
    action: string;
    symbol: string | null;
    side: string | null;
    reason: string;
    equityUsd: number;
    createdAt: string;
  }>;
}): PortfolioNotificationItem[] {
  const {
    accountId,
    accountName,
    isPreset,
    openPositions,
    closedPositions,
    decisions,
  } = params;

  const items: PortfolioNotificationItem[] = [];
  const positionEventTimes: Array<{ symbol: string; kind: NotificationKind; ms: number }> = [];

  for (const p of openPositions) {
    const companyName = getAssetProfile(p.symbol).companyName;
    const ms = new Date(p.openedAt).getTime();
    positionEventTimes.push({ symbol: p.symbol.toUpperCase(), kind: "BUY", ms });
    items.push({
      id: `open-buy-${p.id}`,
      accountId,
      accountName,
      isPreset,
      kind: "BUY",
      symbol: p.symbol,
      companyName,
      title: `Compra de ${companyName}`,
      quantity: p.quantity,
      priceUsd: p.entryPrice,
      amountUsd: p.allocatedUsd,
      pnlUsd: null,
      pnlPct: null,
      detail: p.patternName || "Compra automática en oportunidad real",
      createdAt: p.openedAt,
    });
  }

  for (const c of closedPositions) {
    const companyName = getAssetProfile(c.symbol).companyName;
    const safeQty =
      c.quantity && Number.isFinite(c.quantity) && c.quantity > 0
        ? c.quantity
        : c.entryPrice > 0
          ? c.allocatedUsd / c.entryPrice
          : null;

    const openMs = new Date(c.openedAt).getTime();
    const closeMs = new Date(c.closedAt).getTime();
    const sellKind: NotificationKind = c.closeReason === "ROTATION" ? "ROTATE" : "SELL";

    positionEventTimes.push({ symbol: c.symbol.toUpperCase(), kind: "BUY", ms: openMs });
    positionEventTimes.push({ symbol: c.symbol.toUpperCase(), kind: sellKind, ms: closeMs });

    items.push({
      id: `closed-buy-${c.id}`,
      accountId,
      accountName,
      isPreset,
      kind: "BUY",
      symbol: c.symbol,
      companyName,
      title: `Compra de ${companyName}`,
      quantity: safeQty,
      priceUsd: c.entryPrice,
      amountUsd: c.allocatedUsd,
      pnlUsd: null,
      pnlPct: null,
      detail: c.patternName || "Compra ejecutada por la app",
      createdAt: c.openedAt,
    });

    items.push({
      id: `closed-sell-${c.id}`,
      accountId,
      accountName,
      isPreset,
      kind: sellKind,
      symbol: c.symbol,
      companyName,
      title:
        sellKind === "ROTATE"
          ? `Rotación de ${companyName}`
          : `Venta de ${companyName}`,
      quantity: safeQty,
      priceUsd: c.exitPrice,
      amountUsd: Math.max(0, c.allocatedUsd + c.realizedPnlUsd),
      pnlUsd: c.realizedPnlUsd,
      pnlPct: c.realizedPnlPct,
      detail:
        c.closeReason === "ROTATION"
          ? "Rotación trimestral hacia una mejor oportunidad"
          : c.closeReason === "PARTIAL_TRIM"
            ? "Recorte parcial por sobrepeso"
            : "Salida ejecutada automáticamente",
      createdAt: c.closedAt,
    });
  }

  for (const d of decisions) {
    const kind: NotificationKind =
      d.action === "BUY"
        ? "BUY"
        : d.action === "SELL"
          ? "SELL"
          : d.action === "ROTATE"
            ? "ROTATE"
            : d.action === "YEAR_ROLLOVER"
              ? "ROLLOVER"
              : "HOLD";

    const decMs = new Date(d.createdAt).getTime();
    const symUp = d.symbol?.toUpperCase() ?? null;

    if (
      symUp &&
      (kind === "BUY" || kind === "SELL" || kind === "ROTATE") &&
      positionEventTimes.some(
        (ev) => ev.symbol === symUp && ev.kind === kind && Math.abs(ev.ms - decMs) <= 180_000,
      )
    ) {
      continue;
    }

    const companyName = d.symbol ? getAssetProfile(d.symbol).companyName : null;
    const title =
      kind === "BUY" && companyName
        ? `Compra de ${companyName}`
        : kind === "SELL" && companyName
          ? `Venta de ${companyName}`
          : kind === "ROTATE" && companyName
            ? `Rotación de ${companyName}`
            : kind === "ROLLOVER"
              ? "Nuevo ciclo anual"
              : "Revisión de cartera";

    items.push({
      id: `dec-${d.id}`,
      accountId,
      accountName,
      isPreset,
      kind,
      symbol: d.symbol,
      companyName,
      title,
      quantity: null,
      priceUsd: null,
      amountUsd: null,
      pnlUsd: null,
      pnlPct: null,
      detail: d.reason,
      createdAt: d.createdAt,
    });
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return items;
}
