"use client";

import React, { useMemo, useState } from "react";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import {
  PORTFOLIO_THEMES,
  PortfolioCategory,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";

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
  const [selectedThemes, setSelectedThemes] = useState<string[]>(["ai"]);
  const [symbols, setSymbols] = useState<string[]>(
    PORTFOLIO_THEMES.find((t) => t.id === "ai")?.symbols.slice(0, 8) ?? [],
  );
  const [customTicker, setCustomTicker] = useState("");
  const [name, setName] = useState("Mi Cartera IA & Semis");
  const [riskProfile, setRiskProfile] = useState<RiskProfile>("MODERADO");
  const [initialBalance, setInitialBalance] = useState(10000);
  const [maxLeverage, setMaxLeverage] = useState(3);
  const [allowShorts, setAllowShorts] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inferredCategory: PortfolioCategory = useMemo(() => {
    if (selectedThemes.length === 1) {
      const theme = PORTFOLIO_THEMES.find((t) => t.id === selectedThemes[0]);
      if (theme) return theme.category;
    }
    if (selectedThemes.includes("sp500") && selectedThemes.includes("bonds")) {
      return "SP500_BONDS";
    }
    return "CUSTOM";
  }, [selectedThemes]);

  if (!open) return null;

  const toggleTheme = (themeId: string) => {
    const theme = PORTFOLIO_THEMES.find((t) => t.id === themeId);
    if (!theme) return;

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
        return Array.from(merged).slice(0, 25);
      });
      if (nextThemes.length === 1) {
        setName(`Mi Cartera ${theme.label}`);
        const def = RISK_PROFILE_DEFAULTS[theme.suggestedRisk];
        setRiskProfile(theme.suggestedRisk);
        setMaxLeverage(def.maxLeverage);
        setAllowShorts(def.allowShorts);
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
    setMaxLeverage(def.maxLeverage);
    setAllowShorts(def.allowShorts);
  };

  const handleAddCustomTicker = () => {
    const clean = customTicker.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
    if (!clean) return;
    if (symbols.length >= 25) {
      setError("Máximo 25 activos por cartera.");
      return;
    }
    if (!symbols.includes(clean)) {
      setSymbols((prev) => [...prev, clean]);
    }
    setCustomTicker("");
    setError(null);
  };

  const handleRemoveSymbol = (sym: string) => {
    setSymbols((prev) => prev.filter((s) => s !== sym));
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
          symbols,
          initialBalance: Math.max(100, Number(initialBalance) || 10000),
          maxLeverage,
          allowShorts,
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
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#26334a] bg-[#0b111d] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1a2436] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#f1f5f9]">
                Armar mi Cartera Autónoma 24/7
              </h2>
              <p className="text-[11px] text-[#617189]">
                Elegí tus preferencias: el motor decide compras y ventas todo el año buscando el máximo % anual.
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

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
          {/* Paso 1: Temáticas */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
                1. Elegí una o más temáticas
              </span>
              <span className="font-mono text-[10px] text-[#617189]">
                Combinables (ej. S&amp;P 500 + Bonos + Oro)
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
                    className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-emerald-500/45 bg-emerald-500/10"
                        : "border-[#1a2436] bg-[#080d17] hover:border-[#26334a]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e6edf7]">
                        <span>{theme.label}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-[#617189]">
                        {theme.shortDesc}
                      </p>
                      <div className="mt-1.5 font-mono text-[9px] text-[#93a4bd]">
                        {theme.symbols.slice(0, 5).join(" · ")}
                        {theme.symbols.length > 5 ? ` +${theme.symbols.length - 5}` : ""}
                      </div>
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
          </div>

          {/* Paso 2: Activos */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
                2. Activos incluidos ({symbols.length}/25)
              </span>
            </div>

            <div className="rounded-xl border border-[#1a2436] bg-[#080d17] p-3">
              <div className="flex flex-wrap gap-1.5">
                {symbols.length === 0 ? (
                  <span className="text-[11px] text-[#617189]">
                    Todavía no seleccionaste activos. Elegí una temática arriba o agregá un ticker.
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
                        title={`Quitar ${sym}`}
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
                  placeholder="Agregar ticker (ej. KO, V, JPM, AVAXUSDT)..."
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

          {/* Paso 3: Perfil de riesgo & Objetivo Anual */}
          <div className="space-y-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
              3. Perfil de riesgo &amp; configuración anual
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
                      <span className="font-mono text-[10px] text-amber-300">
                        {def.maxLeverage === 1 ? "Spot x1" : `x${def.maxLeverage}`}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[#617189]">
                      {def.description}
                    </p>
                  </button>
                );
              })}
            </div>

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
                  Capital demo (USD)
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

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              <label className="flex items-center gap-2 text-[#cbd5e1]">
                <span className="text-[11px] text-[#617189]">Palanca máx.:</span>
                <select
                  value={maxLeverage}
                  onChange={(e) => setMaxLeverage(Number(e.target.value))}
                  className="rounded-lg border border-[#1a2436] bg-[#080d17] px-2.5 py-1 font-mono text-xs text-amber-300 outline-none"
                >
                  <option value={1}>x1 (Spot)</option>
                  <option value={2}>x2</option>
                  <option value={3}>x3</option>
                  <option value={5}>x5</option>
                  <option value={10}>x10</option>
                </select>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[#cbd5e1]">
                <input
                  type="checkbox"
                  checked={allowShorts}
                  onChange={(e) => setAllowShorts(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-emerald-500"
                />
                <span className="text-[11px]">Permitir Shorts (ganar en caídas)</span>
              </label>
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
                  Creando y evaluando...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Crear y Activar 24/7
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
