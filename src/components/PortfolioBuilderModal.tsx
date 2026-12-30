"use client";

import React, { useMemo, useState } from "react";
import { Check, Loader2, Play, Plus, ShieldCheck, Sparkles, X } from "lucide-react";
import {
  INVESTOR_STRATEGY_LIST,
  InvestorStrategyId,
  PORTFOLIO_THEMES,
  PortfolioCategory,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";
import type { PortfolioSimulationResult } from "@/lib/portfolio/simulator";

interface PortfolioBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (payload: {
    id: string;
    name: string;
    openPositionsCount: number;
    lastDecisionSummary: string | null;
  }) => Promise<void>;
}

const RISK_ORDER: RiskProfile[] = ["CONSERVADOR", "MODERADO", "AGRESIVO"];

export function PortfolioBuilderModal({
  open,
  onClose,
  onCreated,
}: PortfolioBuilderModalProps) {
  const [selectedThemes, setSelectedThemes] = useState<string[]>(["bonds", "dividends"]);
  const [symbols, setSymbols] = useState<string[]>([
    "SHY",
    "IEF",
    "TLT",
    "BRK-B",
    "MSFT",
    "KO",
    "JNJ",
    "SCHD",
  ]);
  const [customTicker, setCustomTicker] = useState("");
  const [name, setName] = useState("Mi Cartera Calidad & Bonos");
  const [riskProfile, setRiskProfile] = useState<RiskProfile>("CONSERVADOR");
  const [investorStrategy, setInvestorStrategy] =
    useState<InvestorStrategyId>("BUFFETT_VALUE");
  const [initialBalance, setInitialBalance] = useState(10000);
  const [minCashReservePct, setMinCashReservePct] = useState(25);
  const [submitting, setSubmitting] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewSim, setPreviewSim] = useState<PortfolioSimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inferredCategory: PortfolioCategory = useMemo(() => {
    if (selectedThemes.length === 1) {
      const theme = PORTFOLIO_THEMES.find((t) => t.id === selectedThemes[0]);
      if (theme) return theme.category;
    }
    if (selectedThemes.includes("sp500") && selectedThemes.includes("bonds")) {
      return "SP500_BONDS";
    }
    if (selectedThemes.includes("bonds") && selectedThemes.includes("dividends")) {
      return "DIVIDENDS";
    }
    return "CUSTOM";
  }, [selectedThemes]);

  if (!open) return null;

  const toggleTheme = (themeId: string) => {
    const theme = PORTFOLIO_THEMES.find((t) => t.id === themeId);
    if (!theme) return;
    setPreviewSim(null);

    const alreadySelected = selectedThemes.includes(themeId);
    const nextThemes = alreadySelected
      ? selectedThemes.filter((id) => id !== themeId)
      : [...selectedThemes, themeId];

    setSelectedThemes(nextThemes);

    if (alreadySelected) {
      const remainingThemeSymbols = new Set(
        nextThemes.flatMap((id) => PORTFOLIO_THEMES.find((t) => t.id === id)?.symbols ?? []),
      );
      const removedSet = new Set(theme.symbols);
      setSymbols((prev) =>
        prev.filter((s) => !removedSet.has(s) || remainingThemeSymbols.has(s)),
      );
    } else {
      setSymbols((prev) => {
        const merged = new Set([...prev, ...theme.symbols]);
        return Array.from(merged).slice(0, 15);
      });
      if (nextThemes.length === 1) {
        setName(`Mi Cartera ${theme.label}`);
        const def = RISK_PROFILE_DEFAULTS[theme.suggestedRisk];
        setRiskProfile(theme.suggestedRisk);
        setInvestorStrategy(theme.suggestedStrategy);
        setMinCashReservePct(def.minCashReservePct);
      } else {
        const labels = nextThemes
          .slice(0, 2)
          .map((id) => PORTFOLIO_THEMES.find((t) => t.id === id)?.label.split(" ")[0] ?? "");
        setName(`Mi Cartera ${labels.filter(Boolean).join(" + ")}`);
      }
    }
  };

  const handleSelectRisk = (profile: RiskProfile) => {
    setRiskProfile(profile);
    const def = RISK_PROFILE_DEFAULTS[profile];
    setMinCashReservePct(def.minCashReservePct);
    setPreviewSim(null);
  };

  const handleAddCustomTicker = () => {
    const clean = customTicker.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
    if (!clean) return;
    if (symbols.length >= 15) {
      setError("Máximo 15 activos para mantener el estudio y simulación rápidos.");
      return;
    }
    if (!symbols.includes(clean)) {
      setSymbols((prev) => [...prev, clean]);
      setPreviewSim(null);
    }
    setCustomTicker("");
    setError(null);
  };

  const handleRemoveSymbol = (sym: string) => {
    setSymbols((prev) => prev.filter((s) => s !== sym));
    setPreviewSim(null);
  };

  const handlePreviewSimulation = async () => {
    setError(null);
    if (symbols.length === 0) {
      setError("Agregá al menos 1 activo para simular.");
      return;
    }
    setPreviewLoading(true);
    try {
      const def = RISK_PROFILE_DEFAULTS[riskProfile];
      const res = await fetch("/api/portfolios/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbols,
          investorStrategy,
          riskProfile,
          initialCapital: Math.max(100, Number(initialBalance) || 10000),
          minCashReservePct,
          allocationPct: def.allocationPct,
          maxOpenPositions: Math.min(def.maxOpenPositions, Math.max(1, symbols.length)),
          years: 2,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo simular la cartera.");
        return;
      }
      setPreviewSim(json.simulation as PortfolioSimulationResult);
    } catch {
      setError("Error de red ejecutando la vista previa.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError("Elegí un nombre de al menos 2 caracteres.");
      return;
    }
    if (symbols.length === 0) {
      setError("Seleccioná al menos 1 activo o temática.");
      return;
    }

    setSubmitting(true);
    try {
      const def = RISK_PROFILE_DEFAULTS[riskProfile];
      const res = await fetch("/api/portfolios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category: inferredCategory,
          riskProfile,
          investorStrategy,
          minCashReservePct,
          symbols,
          initialBalance: Math.max(100, Number(initialBalance) || 10000),
          maxLeverage: 1,
          allowShorts: false,
          allocationPct: def.allocationPct,
          maxOpenPositions: Math.min(def.maxOpenPositions, Math.max(1, symbols.length)),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo crear la cartera.");
        return;
      }

      await onCreated({
        id: json.portfolio.account.id,
        name: json.portfolio.account.name,
        openPositionsCount: json.portfolio.summary.openCount,
        lastDecisionSummary: json.portfolio.account.lastDecisionSummary,
      });
      onClose();
    } catch {
      setError("Error de red al crear la cartera.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#26334a] bg-[#0b111d] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1a2436] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#f1f5f9]">
                Armar mi Cartera por Preferencias
              </h2>
              <p className="text-[11px] text-[#617189]">
                Solo compramos en oportunidades reales y mantenemos reserva de liquidez esperando el mejor precio.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1a2436] bg-[#0d1320] text-[#93a4bd] hover:text-[#e6edf7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
          {/* Paso 1: Perfil + Estrategia Profesional */}
          <div className="space-y-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
              1. Tu perfil y estrategia profesional
            </span>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {RISK_ORDER.map((profile) => {
                const def = RISK_PROFILE_DEFAULTS[profile];
                const active = riskProfile === profile;
                return (
                  <button
                    key={profile}
                    type="button"
                    onClick={() => handleSelectRisk(profile)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-emerald-500/45 bg-emerald-500/10"
                        : "border-[#1a2436] bg-[#080d17] hover:border-[#26334a]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#e6edf7]">{def.label}</span>
                      <span className="font-mono text-[10px] text-amber-200">
                        Caja ≥ {def.minCashReservePct}%
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[#617189]">
                      {def.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {INVESTOR_STRATEGY_LIST.map((strat) => {
                const active = investorStrategy === strat.id;
                return (
                  <button
                    key={strat.id}
                    type="button"
                    onClick={() => {
                      setInvestorStrategy(strat.id);
                      setPreviewSim(null);
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-cyan-500/45 bg-cyan-500/10"
                        : "border-[#1a2436] bg-[#080d17] hover:border-[#26334a]"
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#e6edf7]">
                      {strat.shortLabel}
                    </div>
                    <div className="text-[10px] text-cyan-300/90">{strat.guru}</div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#617189]">
                      {strat.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paso 2: Temáticas y Activos */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
                2. Combiná temáticas y activos ({symbols.length}/15)
              </span>
              <span className="font-mono text-[10px] text-[#617189]">
                Bonos, Acciones, Oro o Cripto
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PORTFOLIO_THEMES.map((theme) => {
                const active = selectedThemes.includes(theme.id);
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => toggleTheme(theme.id)}
                    className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-emerald-500/45 bg-emerald-500/10"
                        : "border-[#1a2436] bg-[#080d17] hover:border-[#26334a]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#e6edf7]">{theme.label}</div>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-[#617189]">
                        {theme.shortDesc}
                      </p>
                    </div>
                    <div
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? "border-emerald-400 bg-emerald-500 text-[#04110b]"
                          : "border-[#26334a]"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-[#1a2436] bg-[#080d17] p-3">
              <div className="flex flex-wrap gap-1.5">
                {symbols.length === 0 ? (
                  <span className="text-[11px] text-[#617189]">
                    Elegí una temática arriba o agregá tickers manualmente.
                  </span>
                ) : (
                  symbols.map((sym) => (
                    <span
                      key={sym}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#26334a] bg-[#0d1320] px-2 py-1 font-mono text-[11px] text-[#e6edf7]"
                    >
                      {sym}
                      <button
                        type="button"
                        onClick={() => handleRemoveSymbol(sym)}
                        className="text-[#617189] hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={customTicker}
                  onChange={(e) => setCustomTicker(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomTicker();
                    }
                  }}
                  placeholder="Agregar ticker (ej. KO, V, JPM, TLT, AGG, BTCUSDT)..."
                  className="flex-1 rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-1.5 font-mono text-xs text-[#e6edf7] placeholder-[#4f5e75] outline-none focus:border-emerald-500/40"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTicker}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#26334a] bg-[#121a2b] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:border-emerald-500/40 hover:text-emerald-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar
                </button>
              </div>
            </div>
          </div>

          {/* Paso 3: Capital, Liquidez y Previsualización */}
          <div className="space-y-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
              3. Capital, liquidez mínima y simulación previa
            </span>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[10px] uppercase tracking-wider text-[#617189]">
                  Nombre de la cartera
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  className="w-full rounded-xl border border-[#1a2436] bg-[#080d17] px-3 py-2 text-xs text-[#e6edf7] outline-none focus:border-emerald-500/40"
                />
              </label>

              <label>
                <span className="mb-1 block text-[10px] uppercase tracking-wider text-[#617189]">
                  Capital inicial (USD)
                </span>
                <input
                  type="number"
                  min={100}
                  max={10000000}
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#1a2436] bg-[#080d17] px-3 py-2 font-mono text-xs text-[#e6edf7] outline-none focus:border-emerald-500/40"
                />
              </label>
            </div>

            <div className="rounded-xl border border-[#1a2436] bg-[#080d17] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Reserva mínima de liquidez: {minCashReservePct}% en USD
                </span>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={minCashReservePct}
                  onChange={(e) => {
                    setMinCashReservePct(Number(e.target.value));
                    setPreviewSim(null);
                  }}
                  className="w-40 accent-emerald-500"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#617189]">
                Nunca te quedás sin efectivo al instante: la app solo compra cuando aparece una
                oportunidad real y te explica qué precio espera para el resto.
              </p>

              {/* Preview simulation CTA + inline results */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#1a2436] pt-3">
                <button
                  type="button"
                  disabled={previewLoading || symbols.length === 0}
                  onClick={() => void handlePreviewSimulation()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  {previewLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Simulando 2 años...
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Previsualizar Simulación 2 Años
                    </>
                  )}
                </button>

                {previewSim && (
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span
                      className={
                        previewSim.strategy.netReturnPct >= 0
                          ? "font-bold text-emerald-400"
                          : "font-bold text-rose-400"
                      }
                    >
                      Estrategia: {previewSim.strategy.netReturnPct >= 0 ? "+" : ""}
                      {previewSim.strategy.netReturnPct.toFixed(1)}%
                    </span>
                    <span className="text-[#93a4bd]">
                      B&amp;H: {previewSim.buyAndHold.netReturnPct >= 0 ? "+" : ""}
                      {previewSim.buyAndHold.netReturnPct.toFixed(1)}%
                    </span>
                    <span className="text-cyan-300">
                      DD -{previewSim.strategy.maxDrawdownPct.toFixed(1)}%
                    </span>
                    <span className="text-amber-200">
                      Caja {previewSim.strategy.avgCashPct.toFixed(0)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2 border-t border-[#1a2436] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-4 py-2 text-xs font-medium text-[#93a4bd] hover:text-[#e6edf7]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || symbols.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analizando oportunidades...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Crear Cartera (protegiendo liquidez)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
