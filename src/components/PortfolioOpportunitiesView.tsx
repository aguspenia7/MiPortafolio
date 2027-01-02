"use client";

import React, { useState } from "react";
import { BarChart3, Loader2, Plus, X } from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  computeCedearPriceArs,
  formatArs,
  getCedearSpec,
} from "@/lib/argentina/cedears";
import type { PaperPortfolioState } from "@/lib/paper/portfolio";
import { AssetClass } from "@/lib/paper/presets";
import type {
  AssetOpportunityAnalysis,
  OpportunityStatus,
} from "@/lib/portfolio/opportunities";
import type { MarketType } from "@/lib/types";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";

const SIMPLE_STATUS_LABEL: Record<OpportunityStatus, string> = {
  BUY_NOW: "Buen momento",
  NEAR_ZONE: "Casi en precio",
  WAITING_PULLBACK: "Esperar un poco",
  TAKE_PROFIT: "Precio alto hoy",
  AVOID_DOWNTREND: "Mejor evitar",
};

export const STATUS_DOT_META: Record<
  OpportunityStatus,
  { label: string; shortLabel: string; dotColor: string; textColor: string }
> = {
  BUY_NOW: {
    label: "Comprar ahora",
    shortLabel: "Comprar ahora",
    dotColor: "var(--positive)",
    textColor: "var(--positive)",
  },
  NEAR_ZONE: {
    label: "Cerca de zona",
    shortLabel: "Cerca de zona",
    dotColor: "var(--warning)",
    textColor: "var(--warning)",
  },
  WAITING_PULLBACK: {
    label: "Esperando retroceso",
    shortLabel: "Esperar precio",
    dotColor: "var(--text-muted)",
    textColor: "var(--text-secondary)",
  },
  AVOID_DOWNTREND: {
    label: "Tendencia bajista",
    shortLabel: "Evitar",
    dotColor: "var(--negative)",
    textColor: "var(--negative)",
  },
  TAKE_PROFIT: {
    label: "En resistencia",
    shortLabel: "Resistencia",
    dotColor: "var(--warning)",
    textColor: "var(--warning)",
  },
};

export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  BOND: "Bono",
  ETF: "ETF",
  STOCK: "Acción",
  COMMODITY: "Materia Prima",
  CRYPTO: "Cripto",
};

export function fmtAssetPx(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  if (Math.abs(v) >= 1) {
    return `$${v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${v.toFixed(4)}`;
}

interface OpportunityTableProps {
  portfolio: PaperPortfolioState;
  opportunities: AssetOpportunityAnalysis[];
  selectedSymbol: string | null;
  loading: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onSelectSymbol: (symbol: string) => void;
  onUpdateSymbols: (nextSymbols: string[]) => Promise<void>;
  onBuyAsset: (opp: AssetOpportunityAnalysis) => Promise<void>;
}

export function OpportunityTable({
  portfolio,
  opportunities,
  selectedSymbol,
  loading,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onSelectSymbol,
  onUpdateSymbols,
  onBuyAsset: _onBuyAsset,
}: OpportunityTableProps) {
  const isSimple = experienceLevel === "BEGINNER";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 0;
  const [tickerInput, setTickerInput] = useState("");
  const [editing, setEditing] = useState(false);
  const [updatingSymbols, setUpdatingSymbols] = useState(false);

  const openBySymbol = new Map(
    portfolio.openPositions.map((p) => [p.symbol.toUpperCase(), p]),
  );
  const canEdit = portfolio.account.symbols.length > 0;

  const handleAddTicker = async () => {
    const clean = tickerInput.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
    if (!clean || portfolio.account.symbols.includes(clean)) {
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
    <section className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {isSimple
              ? `Empresas de esta cartera (${opportunities.length})`
              : "Plan de Compra y Precios Objetivo"}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {isSimple
              ? "Tocá una empresa para saber qué hace y por qué está en tu cartera."
              : "Hacé clic en un activo para ver soportes, resistencias y el análisis completo"}
          </p>
        </div>

        {canEdit && !isSimple && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
          >
            {editing ? "Listo" : "Editar activos"}
          </button>
        )}
      </div>

      {/* Collapsible inline ticker editor */}
      {canEdit && editing && (
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {portfolio.account.symbols.map((sym) => (
              <span
                key={sym}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
              >
                {sym}
                {portfolio.account.symbols.length > 1 && (
                  <button
                    type="button"
                    disabled={updatingSymbols}
                    onClick={() => void handleRemoveTicker(sym)}
                    className="text-[var(--text-muted)] hover:text-[var(--negative)]"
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
                placeholder="+ ticker (KO, TLT)"
                className="h-7 w-32 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
              <button
                type="button"
                disabled={updatingSymbols || !tickerInput.trim()}
                onClick={() => void handleAddTicker()}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--cta-bg)] px-2.5 text-[11px] font-semibold text-[var(--cta-text)] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" />
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table body */}
      {loading && opportunities.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />
          Estudiando soportes, resistencias y estrategias...
        </div>
      ) : opportunities.length === 0 ? (
        <div className="py-12 text-center text-xs text-[var(--text-muted)]">
          No hay activos para analizar en esta cartera.
        </div>
      ) : isSimple ? (
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          {opportunities.map((opp) => {
            const isSelected = selectedSymbol?.toUpperCase() === opp.symbol.toUpperCase();
            const inPortfolio = openBySymbol.has(opp.symbol.toUpperCase());
            const cedear = isArs ? getCedearSpec(opp.symbol) : null;
            const cedearPxArs =
              cedear && ccl > 0 ? computeCedearPriceArs(opp.currentPrice, ccl, cedear.ratio) : null;
            const badge = inPortfolio
              ? { label: "En tu cartera", cls: "bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]" }
              : opp.status === "BUY_NOW"
                ? { label: "Buen precio hoy", cls: "bg-emerald-500/15 text-[var(--positive)]" }
                : opp.status === "NEAR_ZONE"
                  ? { label: "Casi en precio", cls: "bg-amber-500/15 text-[var(--warning)]" }
                  : opp.status === "AVOID_DOWNTREND"
                    ? { label: "Evitar hoy", cls: "bg-red-500/15 text-[var(--negative)]" }
                    : { label: "Esperando precio", cls: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]" };

            return (
              <button
                key={opp.symbol}
                type="button"
                onClick={() => onSelectSymbol(opp.symbol)}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] shadow-sm"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/30 hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AssetLogo symbol={opp.symbol} size="md" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {opp.companyName}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {opp.sector}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${badge.cls}`}>
                    {badge.label}
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {isArs && cedearPxArs !== null ? formatArs(cedearPxArs) : fmtAssetPx(opp.currentPrice)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className={`w-full border-collapse text-left text-xs tabular-nums ${isSimple ? "min-w-[420px]" : "min-w-[600px]"}`}>
            <thead className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3">{isSimple ? "Empresa" : "Activo"}</th>
                <th className="px-3 py-3 text-right">{isSimple ? "Precio hoy" : "Actual"}</th>
                {!isSimple && <th className="px-3 py-3">Buscamos</th>}
                <th className="px-3 py-3">{isSimple ? "Momento" : "Estado"}</th>
                <th className="px-5 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {opportunities.map((opp) => {
                const st = STATUS_DOT_META[opp.status];
                const statusLabel = isSimple ? SIMPLE_STATUS_LABEL[opp.status] : st.shortLabel;
                const isSelected = selectedSymbol?.toUpperCase() === opp.symbol.toUpperCase();
                const inPortfolio = openBySymbol.has(opp.symbol.toUpperCase());
                const cedear = isArs ? getCedearSpec(opp.symbol) : null;
                const cedearPxArs =
                  cedear && ccl > 0 ? computeCedearPriceArs(opp.currentPrice, ccl, cedear.ratio) : null;
                const cedearTargetArs =
                  cedear && ccl > 0 ? computeCedearPriceArs(opp.targetBuyPrice, ccl, cedear.ratio) : null;

                return (
                  <tr
                    key={opp.symbol}
                    onClick={() => onSelectSymbol(opp.symbol)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? "bg-[var(--bg-subtle)]"
                        : "hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <AssetLogo symbol={opp.symbol} size="sm" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                              {isSimple ? opp.companyName : opp.symbol}
                            </span>
                            {isArs && cedear ? (
                              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[var(--text-secondary)]">
                                {cedear.isLocalArg
                                  ? `BYMA ${cedear.bymaTicker}`
                                  : `CEDEAR ${cedear.bymaTicker} ${cedear.ratio}:1`}
                              </span>
                            ) : isArs && !cedear ? (
                              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-muted)]">
                                Solo EE.UU.
                              </span>
                            ) : !isSimple ? (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {ASSET_CLASS_LABEL[opp.assetClass]}
                              </span>
                            ) : null}
                            {inPortfolio && (
                              <span className="rounded bg-[var(--brand-accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--brand-accent)]">
                                En cartera
                              </span>
                            )}
                          </div>
                          {isSimple && (
                            <div className="font-mono text-[10.5px] text-[var(--text-muted)]">
                              {opp.symbol} · {ASSET_CLASS_LABEL[opp.assetClass]}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-3.5 text-right font-mono text-[13px] font-medium text-[var(--text-primary)]">
                      {isArs && cedearPxArs !== null ? (
                        <div>
                          <div>{formatArs(cedearPxArs)}</div>
                          <div className="text-[10px] font-normal text-[var(--text-muted)]">
                            US$ {opp.currentPrice.toFixed(2)}
                          </div>
                        </div>
                      ) : (
                        fmtAssetPx(opp.currentPrice)
                      )}
                    </td>

                    {!isSimple && (
                      <td className="px-3 py-3.5 font-mono text-xs text-[var(--text-secondary)]">
                        {isArs && cedearTargetArs !== null ? (
                          <div>
                            <div className="font-medium text-[var(--text-primary)]">
                              {formatArs(cedearTargetArs)}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              US$ {opp.targetBuyPrice.toFixed(2)}
                              {opp.distanceToTargetPct < -0.5
                                ? ` (${opp.distanceToTargetPct.toFixed(1)}%)`
                                : ""}
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="font-medium text-[var(--text-primary)]">
                              {fmtAssetPx(opp.targetBuyPrice)}
                            </span>
                            {opp.distanceToTargetPct < -0.5 && (
                              <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                                ({opp.distanceToTargetPct.toFixed(1)}%)
                              </span>
                            )}
                          </>
                        )}
                      </td>
                    )}

                    <td className="px-3 py-3.5">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-medium"
                        style={{ color: st.textColor }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: st.dotColor }}
                        />
                        {statusLabel}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSymbol(opp.symbol);
                        }}
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                      >
                        {inPortfolio ? "En cartera" : "Ver detalle"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

interface OpportunityInspectorCardProps {
  opportunity: AssetOpportunityAnalysis | null;
  portfolio: PaperPortfolioState;
  loading: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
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

export function OpportunityInspectorCard({
  opportunity: opp,
  portfolio,
  loading,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onBuyAsset,
  onSellPosition,
  onViewChart,
}: OpportunityInspectorCardProps) {
  const [busy, setBusy] = useState(false);
  const isSimple = experienceLevel === "BEGINNER";
  const isPro = experienceLevel === "PRO";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 0;

  if (loading && !opp) {
    return (
      <div className="flex h-80 flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-xs text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />
        Cargando análisis...
      </div>
    );
  }

  if (!opp) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-muted)]">
        Seleccioná un activo de la tabla para ver su plan de compra, soportes y estrategias.
      </div>
    );
  }

  const openPos = portfolio.openPositions.find(
    (p) => p.symbol.toUpperCase() === opp.symbol.toUpperCase(),
  );
  const st = STATUS_DOT_META[opp.status];

  const supportVal = opp.supports[0] ?? opp.targetBuyLow;
  const resistanceVal = opp.resistances[0] ?? opp.targetSellPrice;
  const rangeLow = Math.min(supportVal, opp.targetBuyLow, opp.currentPrice * 0.985);
  const rangeHigh = Math.max(resistanceVal, opp.targetSellPrice, opp.currentPrice * 1.015);
  const span = Math.max(rangeHigh - rangeLow, 0.0001);
  const pctOf = (px: number) => Math.min(100, Math.max(0, ((px - rangeLow) / span) * 100));
  const zoneLeft = pctOf(opp.targetBuyLow);
  const zoneWidth = Math.max(8, pctOf(opp.targetBuyHigh) - zoneLeft);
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
    <aside className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 lg:sticky lg:top-20">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <AssetLogo symbol={opp.symbol} size="lg" />
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              {isSimple ? opp.companyName : `${opp.companyName} (${opp.symbol})`}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {isSimple
                ? opp.sector
                : `${opp.sector} · Calidad ${opp.qualityTier} · Score ${opp.opportunityScore}/100`}
            </p>
          </div>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium"
          style={{ color: st.textColor }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: st.dotColor }}
          />
          {isSimple
            ? SIMPLE_STATUS_LABEL[opp.status]
            : opp.isHighConvictionDip
              ? "Gran caída"
              : st.shortLabel}
        </span>
      </div>

      {/* Big Current Price (CEDEAR ARS when Argentina mode is active) */}
      {(() => {
        const cedear = isArs ? getCedearSpec(opp.symbol) : null;
        const pxArs = cedear && ccl > 0 ? computeCedearPriceArs(opp.currentPrice, ccl, cedear.ratio) : null;
        const targetArs = cedear && ccl > 0 ? computeCedearPriceArs(opp.targetBuyPrice, ccl, cedear.ratio) : null;

        return (
          <div className="mt-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                {pxArs !== null ? formatArs(pxArs) : fmtAssetPx(opp.currentPrice)}
              </span>
              {!isSimple &&
                (opp.distanceToTargetPct < -0.5 ? (
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    Obj. {targetArs !== null ? formatArs(targetArs) : fmtAssetPx(opp.targetBuyPrice)} (
                    {opp.distanceToTargetPct.toFixed(1)}%)
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[var(--positive)]">
                    En zona buscada
                  </span>
                ))}
            </div>
            {isArs && (
              isSimple ? (
                cedear && (
                  <div className="mt-1.5">
                    <span className="inline-flex rounded-full bg-[var(--brand-accent-soft)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--brand-accent)]">
                      Operable en pesos en Argentina
                    </span>
                  </div>
                )
              ) : (
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                  <span>US$ {opp.currentPrice.toFixed(2)} en EE.UU.</span>
                  {cedear ? (
                    <span className="rounded bg-[var(--brand-accent-soft)] px-1.5 py-0.5 font-sans text-[10px] font-medium text-[var(--brand-accent)]">
                      {cedear.isProxy
                        ? `${cedear.proxyNote} (${cedear.ratio}:1)`
                        : cedear.isLocalArg
                          ? `Acción Argentina · BYMA ${cedear.bymaTicker} (${cedear.ratio}:1)`
                          : `CEDEAR ${cedear.bymaTicker} · Ratio ${cedear.ratio}:1`}
                    </span>
                  ) : (
                    <span className="font-sans text-[10px]">No cotiza como CEDEAR en BYMA</span>
                  )}
                </div>
              )
            )}
          </div>
        );
      })()}

      {/* Clean Price Thermometer — shown in Intermedio & Pro */}
      {!isSimple && (
        <div className="mt-5">
          <div className="relative h-1.5 w-full rounded-full bg-[var(--bg-subtle)]">
            <div
              className="absolute top-0 h-full rounded-full bg-[var(--positive)]/35"
              style={{ left: `${zoneLeft}%`, width: `${zoneWidth}%` }}
            />
            <div
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--text-primary)] bg-[var(--bg-card)] shadow-sm transition-all"
              style={{ left: `${curPct}%` }}
              title={`Precio actual: ${fmtAssetPx(opp.currentPrice)}`}
            />
          </div>
          <div className="mt-2.5 flex justify-between font-mono text-[11px] tabular-nums">
            <div>
              <div className="font-sans text-[10px] text-[var(--text-muted)]">Soporte</div>
              <div className="font-medium text-[var(--text-primary)]">{fmtAssetPx(supportVal)}</div>
            </div>
            <div className="text-center">
              <div className="font-sans text-[10px] text-[var(--text-muted)]">Zona compra</div>
              <div className="font-medium text-[var(--positive)]">
                {fmtAssetPx(opp.targetBuyPrice)}
              </div>
            </div>
            <div className="text-right">
              <div className="font-sans text-[10px] text-[var(--text-muted)]">Resistencia</div>
              <div className="font-medium text-[var(--text-primary)]">
                {fmtAssetPx(resistanceVal)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Company Capability + Plain Spanish Buy & Hold Explanation */}
      <div className="mt-5 space-y-2.5 rounded-lg bg-[var(--bg-subtle)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-[var(--text-primary)]">
            {isSimple ? SIMPLE_STATUS_LABEL[opp.status] : opp.headline}
          </p>
        </div>
        {!isSimple && <p>{opp.priceExplanation}</p>}

        <div className={isSimple ? "" : "border-t border-[var(--border-subtle)] pt-2.5"}>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isSimple
                ? `¿Por qué elegimos ${opp.companyName}?`
                : `Por qué vale la pena (${opp.companyName})`}
            </span>
            {!isSimple && (
              <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)]">
                {opp.investorRole}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {opp.capabilitySummary}
          </p>
          {opp.growthDrivers && opp.growthDrivers.length > 0 && (
            <ul className="mt-2 space-y-1 text-[11px] text-[var(--text-secondary)]">
              {(isSimple ? opp.growthDrivers.slice(0, 2) : opp.growthDrivers).map((drv, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--positive)]" />
                  <span>{drv}</span>
                </li>
              ))}
            </ul>
          )}
          {!isSimple && opp.keyRisk && (
            <p className="mt-2 text-[10.5px] text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-secondary)]">Riesgo clave:</span>{" "}
              {opp.keyRisk}
            </p>
          )}
        </div>

        {!isSimple && (
          <div className="border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
            Caída desde máx. 52s:{" "}
            <span className="font-mono font-medium text-[var(--text-primary)]">
              -{opp.drawdownFrom52wHighPct.toFixed(1)}%
            </span>
            {" · "}Rango ideal: -{opp.idealDipMinPct}% a -{opp.idealDipMaxPct}%
          </div>
        )}
      </div>

      {/* 4-Pillar Institutional Compounder Study — Intermedio & Pro */}
      {!isSimple && opp.pillars && (
        <div className="mt-5">
          <div className="mb-2.5 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[var(--text-primary)]">
              Estudio en 4 pilares
            </span>
            <span className="font-mono text-[var(--text-muted)]">
              Compounder {opp.compounderScore}/100
            </span>
          </div>
          <div className="space-y-2">
            {(
              [
                ["Calidad de negocio", opp.pillars.qualityScore],
                ["Tendencia 6–12M", opp.pillars.momentumScore],
                ["Precio de entrada", opp.pillars.entryPriceScore],
                ["Consistencia", opp.pillars.consistencyScore],
              ] as const
            ).map(([label, val]) => {
              const strong = val >= 68;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">{label}</span>
                    <span
                      className={`font-mono font-medium tabular-nums ${
                        strong ? "text-[var(--positive)]" : "text-[var(--text-primary)]"
                      }`}
                    >
                      {val}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(4, val))}%`,
                        backgroundColor: strong
                          ? "var(--positive)"
                          : val >= 50
                            ? "var(--brand-accent)"
                            : "var(--text-muted)",
                        opacity: strong ? 0.9 : 0.65,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Institutional Technical & Fundamental Breakdown — Pro only */}
      {isPro && opp.proThesis && (
        <div className="mt-5 rounded-xl border border-[var(--border-strong)]/60 bg-[var(--bg-subtle)]/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Análisis Técnico &amp; Fundamental
            </span>
            <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-[var(--brand-accent)]">
              Pro
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {opp.proThesis.tags.map((tag, i) => (
              <span
                key={i}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]"
              >
                {tag}
              </span>
            ))}
          </div>

          <p className="mt-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {opp.proThesis.summary}
          </p>

          {/* Estructura Técnica 2x3 Grid */}
          <div className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Estructura Técnica
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 font-mono text-[10.5px] tabular-nums">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Cruce / Tendencia</div>
              <div className="mt-0.5 truncate font-sans text-[10.5px] font-semibold text-[var(--text-primary)]" title={opp.proThesis.maCrossState}>
                {opp.proThesis.maCrossState}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">EMA 50 / 200</div>
              <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {opp.ema50 !== null ? fmtAssetPx(opp.ema50) : "—"} / {opp.ema200 !== null ? fmtAssetPx(opp.ema200) : "—"}
              </div>
              {opp.proThesis.distEma200Pct !== null && (
                <div className={`text-[9.5px] ${opp.proThesis.distEma200Pct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}`}>
                  {opp.proThesis.distEma200Pct >= 0 ? "+" : ""}
                  {opp.proThesis.distEma200Pct.toFixed(1)}% vs EMA200
                </div>
              )}
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Soportes (S1 / S2)</div>
              <div className="mt-0.5 font-semibold text-[var(--positive)]">
                {opp.supports.length > 0
                  ? opp.supports.slice(0, 2).map((s) => fmtAssetPx(s)).join(" · ")
                  : "—"}
              </div>
              {opp.proThesis.distSupportPct !== null && (
                <div className="text-[9.5px] text-[var(--text-muted)]">
                  S1 a {opp.proThesis.distSupportPct.toFixed(1)}%
                </div>
              )}
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Resistencias (R1 / R2)</div>
              <div className="mt-0.5 font-semibold text-[var(--warning)]">
                {opp.resistances.length > 0
                  ? opp.resistances.slice(0, 2).map((r) => fmtAssetPx(r)).join(" · ")
                  : "Máx. 52s"}
              </div>
              {opp.proThesis.distResistancePct !== null && (
                <div className="text-[9.5px] text-[var(--text-muted)]">
                  R1 +{opp.proThesis.distResistancePct.toFixed(1)}%
                </div>
              )}
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">RSI(14) · ADX · Z-20</div>
              <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {opp.proThesis.rsi14 !== null ? opp.proThesis.rsi14.toFixed(0) : "—"} ·{" "}
                {opp.proThesis.adx14 !== null ? opp.proThesis.adx14.toFixed(0) : "—"} ·{" "}
                {opp.proThesis.zScore20 !== null ? `${opp.proThesis.zScore20 >= 0 ? "+" : ""}${opp.proThesis.zScore20.toFixed(1)}σ` : "—"}
              </div>
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">
                {opp.proThesis.macdState}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Vol. Rel · ATR · R:R</div>
              <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {opp.proThesis.relVolume !== null ? `${opp.proThesis.relVolume.toFixed(1)}×` : "—"} ·{" "}
                {opp.atrPct.toFixed(1)}% ·{" "}
                {opp.riskRewardRatio.toFixed(1)}R
              </div>
              <div className="font-sans text-[9.5px] text-[var(--text-muted)]">
                Beta {opp.proThesis.beta.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Valuación & Fundamentales */}
          <div className="mt-3 flex items-center justify-between text-[10px]">
            <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Valuación &amp; Fundamentales
            </span>
            <span className="font-medium text-[var(--text-secondary)]">
              {opp.proThesis.valuationLabel}
            </span>
          </div>

          {opp.proThesis.forwardPeEst !== null ? (
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 font-mono text-[10.5px] tabular-nums">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Fwd P/E est.</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.proThesis.forwardPeEst.toFixed(1)}x
                </div>
                {opp.proThesis.peDiscountVs5yPct !== null && (
                  <div className={`text-[9.5px] ${opp.proThesis.peDiscountVs5yPct <= 0 ? "text-[var(--positive)]" : "text-[var(--warning)]"}`}>
                    {opp.proThesis.peDiscountVs5yPct >= 0 ? "+" : ""}
                    {opp.proThesis.peDiscountVs5yPct.toFixed(0)}% vs 5A
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">EV / EBITDA</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.proThesis.evEbitdaEst !== null ? `${opp.proThesis.evEbitdaEst.toFixed(1)}x` : "N/A"}
                </div>
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">
                  P/E 5A: {opp.proThesis.pe5yAvg?.toFixed(1) ?? "—"}x
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Margen Op.</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.proThesis.operatingMarginPct !== null ? `${opp.proThesis.operatingMarginPct.toFixed(1)}%` : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Crec. EPS</div>
                <div className={`mt-0.5 font-semibold ${(opp.proThesis.epsGrowthPct ?? 0) >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}`}>
                  {opp.proThesis.epsGrowthPct !== null
                    ? `${opp.proThesis.epsGrowthPct >= 0 ? "+" : ""}${opp.proThesis.epsGrowthPct.toFixed(1)}%`
                    : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">ROE</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.proThesis.roePct !== null ? `${opp.proThesis.roePct.toFixed(0)}%` : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Div. Yield</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.dividendYieldPct.toFixed(2)}%
                </div>
              </div>
            </div>
          ) : opp.proThesis.bondYtmPct !== undefined ? (
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 font-mono text-[10.5px] tabular-nums">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">YTM estimado</div>
                <div className="mt-0.5 font-semibold text-[var(--positive)]">
                  {opp.proThesis.bondYtmPct.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Duración efectiva</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {(opp.proThesis.bondDurationYrs ?? 0).toFixed(1)} años
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Beta</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.proThesis.beta.toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Volatilidad anual</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.annualizedVolPct.toFixed(1)}%
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 font-mono text-[10.5px] tabular-nums">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Volatilidad anual</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.annualizedVolPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Beta</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {opp.proThesis.beta.toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Drawdown 52s</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  −{opp.drawdownFrom52wHighPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] text-[var(--text-muted)]">Retorno 12M</div>
                <div className={`mt-0.5 font-semibold ${opp.ret252dPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}`}>
                  {opp.ret252dPct >= 0 ? "+" : ""}
                  {opp.ret252dPct.toFixed(1)}%
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Professional Investor Alignment Bars — Pro only */}
      {isPro && (
        <div className="mt-5">
          <div className="mb-2.5 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[var(--text-primary)]">
              Estrategias profesionales
            </span>
            <span className="text-[var(--text-muted)]">Puntaje / 100</span>
          </div>
          <div className="space-y-2">
            {opp.strategyVerdicts.map((v) => (
              <div key={v.strategyId} title={v.summary} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)]">{v.label}</span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      v.passed ? "text-[var(--positive)]" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {v.score}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(4, v.score))}%`,
                      backgroundColor: v.passed ? "var(--positive)" : "var(--text-muted)",
                      opacity: v.passed ? 0.9 : 0.4,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Best Historical Pattern — Pro only */}
      {isPro && (
        <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-primary)]">Patrones (últimos años): </span>
          {opp.patternInsight}
        </div>
      )}

      {/* App-Managed Autonomous Signal Status (read-only — no manual buy/sell) */}
      <div className="mt-5 space-y-2.5">
        <div
          className={`rounded-lg border p-3.5 text-xs ${
            openPos
              ? "border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)]"
              : opp.status === "BUY_NOW"
                ? "border-emerald-500/30 bg-[var(--positive-soft)]"
                : opp.status === "AVOID_DOWNTREND"
                  ? "border-[var(--negative)]/25 bg-[var(--negative-soft)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--text-primary)]">
              {openPos
                ? "En cartera · Seguimiento automático"
                : opp.status === "BUY_NOW"
                  ? "Señal de compra activa"
                  : opp.status === "AVOID_DOWNTREND"
                    ? "Descartada por tendencia"
                    : "En observación · Esperando precio"}
            </span>
            <span className="rounded bg-[var(--bg-card)]/70 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Auto
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {isSimple
              ? openPos
                ? "Ya está en tu cartera y la app la cuida automáticamente."
                : opp.status === "BUY_NOW"
                  ? "Está a buen precio hoy: la app la prioriza en la próxima compra."
                  : "La app espera un mejor precio antes de comprarla."
              : openPos
                ? `Comprada en $${openPos.entryPrice.toFixed(2)} (${openPos.unrealizedPnlPct >= 0 ? "+" : ""}${openPos.unrealizedPnlPct.toFixed(1)}%). MiPortafolio mantiene esta posición y solo rotará automáticamente si surge una oportunidad superior.`
                : opp.status === "BUY_NOW"
                  ? "MiPortafolio prioriza esta acción en su próxima compra automática o al ingresar tu aporte mensual."
                  : opp.status === "AVOID_DOWNTREND"
                    ? "La app mantiene la liquidez protegida fuera de este activo hasta confirmar recuperación estructural."
                    : `La app todavía no compra: espera una entrada más favorable cerca de ${fmtAssetPx(opp.targetBuyPrice)}.`}
          </p>
        </div>

        {!isSimple && (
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
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-transparent text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Ver gráfico histórico (2A)
          </button>
        )}
      </div>
    </aside>
  );
}
