"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  Wallet,
  X,
} from "lucide-react";
import type { PaperPortfolioState } from "@/lib/paper/portfolio";
import { AssetClass, INVESTOR_STRATEGIES, InvestorStrategyId } from "@/lib/paper/presets";
import type {
  AssetOpportunityAnalysis,
  OpportunityStatus,
} from "@/lib/portfolio/opportunities";
import type { MarketType } from "@/lib/types";

interface PortfolioOpportunitiesViewProps {
  portfolio: PaperPortfolioState;
  opportunities: AssetOpportunityAnalysis[];
  loading: boolean;
  error: string | null;
  warnings: string[];
  onRefresh: () => Promise<void>;
  onUpdateSymbols: (nextSymbols: string[]) => Promise<void>;
  onBuyAsset: (opp: AssetOpportunityAnalysis) => Promise<void>;
  onSellPosition: (positionId: string, sellPct: number) => Promise<void>;
  onViewChart: (params: {
    symbol: string;
    market: MarketType;
    timeframe: "15m" | "1h" | "4h" | "1d";
    patternId: string;
    patternName: string;
  }) => Promise<void>;
}

const STATUS_META: Record<
  OpportunityStatus,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  BUY_NOW: {
    label: "Comprar ahora",
    badgeClass: "border-emerald-500/45 bg-emerald-500/15 text-emerald-300",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  NEAR_ZONE: {
    label: "Cerca de zona",
    badgeClass: "border-cyan-500/40 bg-cyan-500/15 text-cyan-200",
    icon: <Target className="h-3.5 w-3.5" />,
  },
  WAITING_PULLBACK: {
    label: "Esperar precio",
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-200",
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  AVOID_DOWNTREND: {
    label: "Tendencia bajista",
    badgeClass: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    icon: <TrendingDown className="h-3.5 w-3.5" />,
  },
  TAKE_PROFIT: {
    label: "En resistencia",
    badgeClass: "border-orange-500/40 bg-orange-500/15 text-orange-200",
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
  },
};

const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  BOND: "Bono",
  ETF: "ETF",
  STOCK: "Acción",
  COMMODITY: "Materia Prima",
  CRYPTO: "Cripto",
};

function fmtPx(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  if (Math.abs(v) >= 1000) {
    return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (Math.abs(v) >= 1) {
    return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${v.toFixed(4)}`;
}

export function PortfolioOpportunitiesView({
  portfolio,
  opportunities,
  loading,
  error,
  warnings,
  onRefresh,
  onUpdateSymbols,
  onBuyAsset,
  onSellPosition,
  onViewChart,
}: PortfolioOpportunitiesViewProps) {
  const [tickerInput, setTickerInput] = useState("");
  const [updatingSymbols, setUpdatingSymbols] = useState(false);
  const [busySymbol, setBusySymbol] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | OpportunityStatus>("ALL");

  const openBySymbol = new Map(
    portfolio.openPositions.map((p) => [p.symbol.toUpperCase(), p]),
  );

  const strategyMeta =
    INVESTOR_STRATEGIES[portfolio.account.investorStrategy as InvestorStrategyId] ??
    INVESTOR_STRATEGIES.BALANCED_QUANT;

  const canAddOrRemove = portfolio.account.symbols.length > 0;
  const visibleOpps =
    statusFilter === "ALL"
      ? opportunities
      : opportunities.filter((o) => o.status === statusFilter);

  const counts = {
    buy: opportunities.filter((o) => o.status === "BUY_NOW").length,
    near: opportunities.filter((o) => o.status === "NEAR_ZONE").length,
    wait: opportunities.filter((o) => o.status === "WAITING_PULLBACK").length,
    avoid: opportunities.filter(
      (o) => o.status === "AVOID_DOWNTREND" || o.status === "TAKE_PROFIT",
    ).length,
  };

  const handleAddTicker = async () => {
    const clean = tickerInput.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
    if (!clean) return;
    if (portfolio.account.symbols.includes(clean)) {
      setTickerInput("");
      return;
    }
    setUpdatingSymbols(true);
    try {
      await onUpdateSymbols([...portfolio.account.symbols, clean]);
      setTickerInput("");
    } finally {
      setUpdatingSymbols(false);
    }
  };

  const handleRemoveTicker = async (sym: string) => {
    if (portfolio.account.symbols.length <= 1) return;
    setUpdatingSymbols(true);
    try {
      await onUpdateSymbols(portfolio.account.symbols.filter((s) => s !== sym));
    } finally {
      setUpdatingSymbols(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Strategy Rule + Quick Asset Editor */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${strategyMeta.badgeClass}`}
              >
                <Sparkles className="h-3 w-3" />
                {strategyMeta.label} ({strategyMeta.guru})
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                Piso liquidez: {portfolio.account.minCashReservePct}% USD
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#93a4bd]">
              {strategyMeta.buyRule}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1f2b40] bg-[#0d1320] px-3 py-2 text-xs font-medium text-[#cbd5e1] transition hover:border-emerald-500/40 hover:text-emerald-200 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Re-analizar precios
          </button>
        </div>

        {/* Inline add/remove assets bar */}
        {canAddOrRemove && (
          <div className="mt-4 border-t border-[#1a2436] pt-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#617189]">
              <span>Activos en seguimiento ({portfolio.account.symbols.length})</span>
              <span>Agregá o quitá acciones/bonos para recalcular oportunidades y simulación</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {portfolio.account.symbols.map((sym) => (
                <span
                  key={sym}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1f2b40] bg-[#080d17] px-2 py-1 font-mono text-[11px] text-[#e6edf7]"
                >
                  {sym}
                  {portfolio.account.symbols.length > 1 && (
                    <button
                      type="button"
                      disabled={updatingSymbols}
                      onClick={() => void handleRemoveTicker(sym)}
                      className="text-[#617189] hover:text-rose-400 disabled:opacity-40"
                      title={`Quitar ${sym}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}

              <div className="flex items-center gap-1.5 pl-1">
                <input
                  type="text"
                  value={tickerInput}
                  onChange={(e) => setTickerInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddTicker();
                    }
                  }}
                  placeholder="+ ticker (ej. KO, TLT)"
                  className="w-36 rounded-lg border border-[#1f2b40] bg-[#080d17] px-2.5 py-1 font-mono text-[11px] text-[#e6edf7] placeholder-[#4f5e75] outline-none focus:border-emerald-500/40"
                />
                <button
                  type="button"
                  disabled={updatingSymbols || !tickerInput.trim()}
                  onClick={() => void handleAddTicker()}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                  Agregar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Status Summary Pills */}
      {opportunities.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={statusFilter === "ALL"} onClick={() => setStatusFilter("ALL")}>
            Todos ({opportunities.length})
          </FilterChip>
          <FilterChip
            active={statusFilter === "BUY_NOW"}
            onClick={() => setStatusFilter("BUY_NOW")}
            cls="text-emerald-300"
          >
            Comprar ahora ({counts.buy})
          </FilterChip>
          <FilterChip
            active={statusFilter === "NEAR_ZONE"}
            onClick={() => setStatusFilter("NEAR_ZONE")}
            cls="text-cyan-200"
          >
            Cerca de zona ({counts.near})
          </FilterChip>
          <FilterChip
            active={statusFilter === "WAITING_PULLBACK"}
            onClick={() => setStatusFilter("WAITING_PULLBACK")}
            cls="text-amber-200"
          >
            Esperar precio ({counts.wait})
          </FilterChip>
          <FilterChip
            active={statusFilter === "AVOID_DOWNTREND" || statusFilter === "TAKE_PROFIT"}
            onClick={() => setStatusFilter("AVOID_DOWNTREND")}
            cls="text-rose-300"
          >
            Evitar / Resistencia ({counts.avoid})
          </FilterChip>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          {error}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 text-[11px] text-amber-200/90">
          Algunos activos no devolvieron historial completo: {warnings.join(" · ")}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && opportunities.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#1a2436] bg-[#0b111d] py-20 text-xs text-[#93a4bd]">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
          <span>Estudiando soportes, resistencias, patrones 2–3A y estrategias profesionales...</span>
        </div>
      ) : visibleOpps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#26334a] bg-[#0b111d] py-14 text-center text-xs text-[#617189]">
          No hay activos en esta categoría de estado ahora mismo.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {visibleOpps.map((opp) => {
            const st = STATUS_META[opp.status];
            const openPos = openBySymbol.get(opp.symbol.toUpperCase());
            const isBusy = busySymbol === opp.symbol;

            // Price bar position between nearest support (or targetBuyLow) and resistance (or targetSellPrice)
            const rangeLow = Math.min(
              opp.supports[0] ?? opp.targetBuyLow,
              opp.targetBuyLow,
              opp.currentPrice * 0.98,
            );
            const rangeHigh = Math.max(
              opp.resistances[0] ?? opp.targetSellPrice,
              opp.targetSellPrice,
              opp.currentPrice * 1.02,
            );
            const span = Math.max(rangeHigh - rangeLow, 0.0001);
            const pctOf = (px: number) => Math.min(100, Math.max(0, ((px - rangeLow) / span) * 100));
            const zoneLeft = pctOf(opp.targetBuyLow);
            const zoneWidth = Math.max(4, pctOf(opp.targetBuyHigh) - zoneLeft);
            const curPct = pctOf(opp.currentPrice);

            const chartPatternId =
              opp.activePattern?.patternId ??
              opp.topHistoricalPatterns[0]?.patternId ??
              "sr_support_bounce_long";
            const chartPatternName =
              opp.activePattern?.patternName ??
              opp.topHistoricalPatterns[0]?.patternName ??
              "Rebote en Soporte Pivote";

            return (
              <div
                key={opp.symbol}
                className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 transition hover:border-[#26334a]"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-[#f1f5f9]">
                        {opp.symbol}
                      </span>
                      <span className="rounded bg-[#121a2b] px-1.5 py-0.5 text-[10px] font-medium text-[#93a4bd]">
                        {ASSET_CLASS_LABEL[opp.assetClass]}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${st.badgeClass}`}
                      >
                        {st.icon}
                        {st.label}
                      </span>
                      {openPos && (
                        <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                          EN CARTERA ({openPos.unrealizedPnlPct >= 0 ? "+" : ""}
                          {openPos.unrealizedPnlPct.toFixed(1)}%)
                        </span>
                      )}
                      <span className="rounded bg-[#0d1320] px-1.5 py-0.5 font-mono text-[10px] text-[#93a4bd]">
                        Score {opp.opportunityScore}/100
                      </span>
                    </div>

                    <h4 className="mt-2 text-sm font-semibold text-[#e6edf7]">
                      {opp.headline}
                    </h4>
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onViewChart({
                          symbol: opp.symbol,
                          market: opp.market,
                          timeframe: "1d",
                          patternId: chartPatternId,
                          patternName: chartPatternName,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#1f2b40] bg-[#0d1320] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition hover:border-cyan-500/40 hover:text-cyan-200"
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      Ver Gráfico
                    </button>

                    {openPos ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusySymbol(opp.symbol);
                            try {
                              await onSellPosition(openPos.id, 50);
                            } finally {
                              setBusySymbol(null);
                            }
                          }}
                          className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
                        >
                          Vender 50%
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusySymbol(opp.symbol);
                            try {
                              await onSellPosition(openPos.id, 100);
                            } finally {
                              setBusySymbol(null);
                            }
                          }}
                          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          Vender todo
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusySymbol(opp.symbol);
                          try {
                            await onBuyAsset(opp);
                          } finally {
                            setBusySymbol(null);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                          opp.status === "BUY_NOW"
                            ? "bg-emerald-500 text-[#04110b] hover:bg-emerald-400"
                            : "border border-[#26334a] bg-[#121a2b] text-[#e6edf7] hover:border-emerald-500/40"
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Wallet className="h-3.5 w-3.5" />
                        )}
                        {opp.status === "BUY_NOW" ? "Comprar ahora" : "Comprar igual"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Price Metrics Grid */}
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#1a2436] bg-[#080d17] p-3.5 font-mono text-xs tabular-nums sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <div className="text-[10px] font-sans text-[#617189]">Precio actual</div>
                    <div className="mt-0.5 font-semibold text-[#f1f5f9]">
                      {fmtPx(opp.currentPrice)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-[#617189]">Zona buscada</div>
                    <div className="mt-0.5 font-semibold text-emerald-400">
                      {fmtPx(opp.targetBuyPrice)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-[#617189]">Distancia</div>
                    <div
                      className={`mt-0.5 font-semibold ${
                        opp.distanceToTargetPct >= -1
                          ? "text-emerald-400"
                          : opp.distanceToTargetPct >= -4
                            ? "text-cyan-300"
                            : "text-amber-300"
                      }`}
                    >
                      {opp.distanceToTargetPct >= 0 ? "En zona" : `${opp.distanceToTargetPct.toFixed(1)}%`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-[#617189]">Soporte clave</div>
                    <div className="mt-0.5 text-[#cbd5e1]">
                      {fmtPx(opp.supports[0] ?? null)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-[#617189]">Resistencia / Obj.</div>
                    <div className="mt-0.5 text-cyan-300">{fmtPx(opp.targetSellPrice)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-[#617189]">Stop protección</div>
                    <div className="mt-0.5 text-rose-400">{fmtPx(opp.stopLossPrice)}</div>
                  </div>
                </div>

                {/* Visual Position Bar: Support -> Target Buy Zone -> Resistance */}
                <div className="mt-3">
                  <div className="mb-1 flex justify-between font-mono text-[10px] text-[#617189]">
                    <span>Rango bajo {fmtPx(rangeLow)}</span>
                    <span className="text-emerald-400/90">
                      Zona compra: {fmtPx(opp.targetBuyLow)}–{fmtPx(opp.targetBuyHigh)}
                    </span>
                    <span>Objetivo {fmtPx(rangeHigh)}</span>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#1a2436]">
                    <div
                      className="absolute top-0 h-full rounded-full bg-emerald-500/35"
                      style={{ left: `${zoneLeft}%`, width: `${zoneWidth}%` }}
                    />
                    <div
                      className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f1f5f9] shadow"
                      style={{ left: `${curPct}%` }}
                      title={`Precio actual: ${fmtPx(opp.currentPrice)}`}
                    />
                  </div>
                </div>

                {/* Plain Spanish Explanation */}
                <div className="mt-3.5 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="rounded-xl bg-[#080d17]/70 p-3 text-[11px] leading-relaxed text-[#cbd5e1]">
                    <div className="mb-1 font-semibold text-emerald-300">
                      Qué precio buscamos y por qué
                    </div>
                    <p>{opp.priceExplanation}</p>
                    <p className="mt-1.5 text-[#93a4bd]">{opp.sellPlan}</p>
                  </div>

                  <div className="rounded-xl bg-[#080d17]/70 p-3 text-[11px] leading-relaxed text-[#cbd5e1]">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-300">
                        Patrones históricos (últimos años)
                      </span>
                      <span className="font-mono text-[10px] text-[#617189]">
                        RSI {opp.rsi14 ?? "—"} · Vol {opp.annualizedVolPct}% · R:R{" "}
                        {opp.riskRewardRatio.toFixed(1)}:1
                      </span>
                    </div>
                    <p className="text-[#93a4bd]">{opp.patternInsight}</p>
                    {opp.topHistoricalPatterns.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {opp.topHistoricalPatterns.map((pat) => (
                          <span
                            key={pat.patternId}
                            className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                              pat.isActiveNow
                                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200"
                                : "border-[#1f2b40] bg-[#0d1320] text-[#93a4bd]"
                            }`}
                          >
                            {pat.patternName}: {pat.winRatePct.toFixed(0)}% WR · PF{" "}
                            {pat.profitFactor >= 999 ? "∞" : pat.profitFactor.toFixed(1)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Pro Investor Strategy Verdicts */}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#1a2436] pt-3">
                  {opp.strategyVerdicts.map((v) => (
                    <div
                      key={v.strategyId}
                      title={v.summary}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] ${
                        v.passed
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                          : "border-[#1a2436] bg-[#080d17] text-[#93a4bd]"
                      }`}
                    >
                      <span className="font-semibold">{v.label}</span>
                      <span className="font-mono font-bold">{v.score}</span>
                      <span className="hidden text-[#617189] sm:inline">
                        · obj. {fmtPx(v.targetPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  cls = "",
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  cls?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
        active
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
          : `border-[#1a2436] bg-[#0b111d] text-[#93a4bd] hover:text-[#e6edf7] ${cls}`
      }`}
    >
      {children}
    </button>
  );
}
