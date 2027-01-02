"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Loader2, Play, Plus, X } from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
  getCedearSpec,
} from "@/lib/argentina/cedears";
import {
  EXPANDED_ASSET_CATALOG,
  INVESTOR_STRATEGY_LIST,
  InvestorStrategyId,
  PORTFOLIO_THEMES,
  PortfolioCategory,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";
import type { PortfolioStudyAndSimulationResult } from "@/lib/portfolio/analyze-service";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";
import { CreationStudyReport } from "./CreationStudyReport";

interface PortfolioBuilderModalProps {
  open: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onClose: () => void;
  onOpenDividendCalculator?: () => void;
  onRequireAuth?: () => void;
  onRequireUpgrade?: (reason?: string) => void;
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
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onClose,
  onOpenDividendCalculator,
  onRequireAuth,
  onRequireUpgrade,
  onCreated,
}: PortfolioBuilderModalProps) {
  const isSimple = experienceLevel === "BEGINNER";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 0;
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
  const [catalogSector, setCatalogSector] = useState<string>("Salud & Farma");
  const [showCatalog, setShowCatalog] = useState(false);
  const [name, setName] = useState("Mi Cartera Calidad & Bonos");
  const [riskProfile, setRiskProfile] = useState<RiskProfile>("CONSERVADOR");
  const [investorStrategy, setInvestorStrategy] =
    useState<InvestorStrategyId>("BUFFETT_VALUE");
  const [initialBalance, setInitialBalance] = useState(10000);
  const [fundingMode, setFundingMode] = useState<"LUMP_SUM" | "MONTHLY">("LUMP_SUM");
  const [monthlyContributionUsd, setMonthlyContributionUsd] = useState(100);
  const [minCashReservePct, setMinCashReservePct] = useState(25);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewStudy, setPreviewStudy] =
    useState<PortfolioStudyAndSimulationResult | null>(null);
  const [createdView, setCreatedView] = useState<{
    meta: {
      id: string;
      name: string;
      openPositionsCount: number;
      lastDecisionSummary: string | null;
    };
    study: PortfolioStudyAndSimulationResult | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCreatedView(null);
      setPreviewStudy(null);
      setError(null);
      setErrorCode(null);
      setFinishing(false);
    }
  }, [open]);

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
    setPreviewStudy(null);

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
    setPreviewStudy(null);
  };

  const handleAddCustomTicker = () => {
    const clean = customTicker.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
    if (!clean) return;
    if (symbols.length >= 15) {
      setError("Máximo 15 activos por cartera.");
      return;
    }
    if (!symbols.includes(clean)) {
      setSymbols((prev) => [...prev, clean]);
      setPreviewStudy(null);
    }
    setCustomTicker("");
    setError(null);
  };

  const handleRemoveSymbol = (sym: string) => {
    setSymbols((prev) => prev.filter((s) => s !== sym));
    setPreviewStudy(null);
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
          initialCapital:
            fundingMode === "MONTHLY"
              ? Math.max(20, Number(monthlyContributionUsd) || 100)
              : Math.max(100, Number(initialBalance) || 10000),
          monthlyContributionUsd:
            fundingMode === "MONTHLY"
              ? Math.max(20, Number(monthlyContributionUsd) || 100)
              : 0,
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
      setPreviewStudy(json as PortfolioStudyAndSimulationResult);
    } catch {
      setError("Error de red ejecutando la simulación.");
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
          initialBalance:
            fundingMode === "MONTHLY"
              ? Math.max(20, Number(monthlyContributionUsd) || 100)
              : Math.max(100, Number(initialBalance) || 10000),
          monthlyContributionUsd:
            fundingMode === "MONTHLY"
              ? Math.max(20, Number(monthlyContributionUsd) || 100)
              : 0,
          maxLeverage: 1,
          allowShorts: false,
          allocationPct: def.allocationPct,
          maxOpenPositions: Math.min(def.maxOpenPositions, Math.max(1, symbols.length)),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo crear la cartera.");
        setErrorCode(typeof json.code === "string" ? json.code : null);
        return;
      }

      const meta = {
        id: json.portfolio.account.id,
        name: json.portfolio.account.name,
        openPositionsCount: json.portfolio.summary.openCount,
        lastDecisionSummary: json.portfolio.account.lastDecisionSummary,
      };
      const study = (json.study ?? null) as PortfolioStudyAndSimulationResult | null;

      if (study && (study.annualBacktests.length > 0 || study.opportunities.length > 0)) {
        setCreatedView({ meta, study });
      } else {
        await onCreated(meta);
        onClose();
      }
    } catch {
      setError("Error de red al crear la cartera.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishAndOpen = async () => {
    if (!createdView) {
      onClose();
      return;
    }
    setFinishing(true);
    try {
      await onCreated(createdView.meta);
      onClose();
    } finally {
      setFinishing(false);
    }
  };

  if (createdView && createdView.study) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        onClick={() => void handleFinishAndOpen()}
      >
        <div
          className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Post-Creation Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--positive-soft)] text-[var(--positive)]">
                <CheckCircle2 className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  Cartera creada: {createdView.meta.name}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Así habría rendido tu selección buscando oportunidades reales año por año (sin conocer el futuro).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleFinishAndOpen()}
              disabled={finishing}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Report Body */}
          <div className="flex-1 overflow-y-auto p-6">
            <CreationStudyReport
              portfolioName={createdView.meta.name}
              initialCapitalUsd={Math.max(100, Number(initialBalance) || 10000)}
              study={createdView.study}
              currencyMode={currencyMode}
              argMacro={argMacro}
              experienceLevel={experienceLevel}
            />
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4">
            <span className="text-[11px] text-[var(--text-muted)]">
              {createdView.meta.openPositionsCount > 0
                ? `${createdView.meta.openPositionsCount} posición(es) abierta(s) en oportunidades reales.`
                : "Iniciada en efectivo esperando el mejor precio de entrada."}
            </span>
            <button
              type="button"
              onClick={() => void handleFinishAndOpen()}
              disabled={finishing}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-60"
            >
              {finishing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Abriendo...
                </>
              ) : (
                <>
                  Abrir mi cartera
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl transition-all ${
          previewStudy ? "max-w-4xl" : "max-w-3xl"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
              Armar mi Cartera
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Solo compramos ante oportunidades reales y conservamos liquidez esperando el mejor precio.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
          {onOpenDividendCalculator && (
            <button
              type="button"
              onClick={onOpenDividendCalculator}
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--positive)]/25 bg-[var(--positive-soft)] px-4 py-2.5 text-left text-xs transition hover:opacity-90"
            >
              <span className="text-[var(--text-primary)]">
                <strong>¿Buscás vivir de dividendos?</strong> Probá la Calculadora con perfiles desde Conservador hasta Extremista.
              </span>
              <span className="shrink-0 font-semibold text-[var(--positive)]">Abrir →</span>
            </button>
          )}
          {/* Paso 1 */}
          <div className="space-y-3">
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              {isSimple ? "1. ¿Cuánto riesgo querés asumir?" : "1. Tu perfil y estrategia profesional"}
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
                    className={`rounded-lg border p-3 text-left transition ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {def.label}
                      </span>
                      {!isSimple && (
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          Caja ≥ {def.minCashReservePct}%
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                      {def.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {!isSimple && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {INVESTOR_STRATEGY_LIST.map((strat) => {
                  const active = investorStrategy === strat.id;
                  return (
                    <button
                      key={strat.id}
                      type="button"
                      onClick={() => {
                        setInvestorStrategy(strat.id);
                        setPreviewStudy(null);
                      }}
                      className={`rounded-lg border p-3 text-left transition ${
                        active
                          ? "border-[var(--brand-accent)] bg-[var(--brand-accent-soft)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {strat.shortLabel}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">{strat.guru}</div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]">
                        {strat.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Paso 2 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                2. Combiná temáticas y activos ({symbols.length}/15)
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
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
                    className={`flex items-start justify-between gap-2 rounded-lg border p-3 text-left transition ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {theme.label}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                        {theme.shortDesc}
                      </p>
                    </div>
                    <div
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? "border-[var(--cta-bg)] bg-[var(--cta-bg)] text-[var(--cta-text)]"
                          : "border-[var(--border-strong)]"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="flex flex-wrap gap-1.5">
                {symbols.length === 0 ? (
                  <span className="text-xs text-[var(--text-muted)]">
                    Elegí una temática arriba o agregá tickers manualmente.
                  </span>
                ) : (
                  symbols.map((sym) => {
                    const cedear = isArs ? getCedearSpec(sym) : null;
                    return (
                      <span
                        key={sym}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] py-0.5 pl-1 pr-2 font-mono text-[11px] text-[var(--text-primary)]"
                      >
                        <AssetLogo symbol={sym} size="xs" />
                        <span>{sym}</span>
                        {cedear && (
                          <span className="text-[9.5px] text-[var(--text-muted)]">
                            {cedear.ratio}:1
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveSymbol(sym)}
                          className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })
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
                  placeholder="Agregar ticker (ej. MRNA, LLY, WMT, NU, TLT, BTCUSDT)..."
                  className="h-9 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTicker}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar
                </button>
                <button
                  type="button"
                  onClick={() => setShowCatalog((v) => !v)}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  {showCatalog ? "Ocultar catálogo" : "Explorar +90"}
                </button>
              </div>

              {showCatalog && (
                <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {EXPANDED_ASSET_CATALOG.map((grp) => (
                      <button
                        key={grp.sector}
                        type="button"
                        onClick={() => setCatalogSector(grp.sector)}
                        className={`rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition ${
                          catalogSector === grp.sector
                            ? "border-[var(--text-primary)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {grp.sector}
                      </button>
                    ))}
                  </div>
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                    {(
                      EXPANDED_ASSET_CATALOG.find((g) => g.sector === catalogSector)?.items ??
                      []
                    ).map((item) => {
                      const already = symbols.includes(item.symbol);
                      const cedear = isArs ? getCedearSpec(item.symbol) : null;
                      return (
                        <button
                          key={item.symbol}
                          type="button"
                          onClick={() => {
                            if (already) {
                              handleRemoveSymbol(item.symbol);
                            } else if (symbols.length < 15) {
                              setSymbols((prev) => [...prev, item.symbol]);
                              setPreviewStudy(null);
                              setError(null);
                            } else {
                              setError("Máximo 15 activos por cartera.");
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition ${
                            already
                              ? "border-[var(--positive)] bg-[var(--positive-soft)] text-[var(--positive)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <AssetLogo symbol={item.symbol} size="xs" />
                          <span className="font-mono font-semibold">{item.symbol}</span>
                          <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">
                            {item.name}
                          </span>
                          {cedear && (
                            <span className="font-mono text-[9px] text-[var(--text-muted)]">
                              {cedear.ratio}:1
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Paso 3 */}
          <div className="space-y-3">
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              3. Capital, liquidez mínima y simulación previa
            </span>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setFundingMode("LUMP_SUM");
                  setPreviewStudy(null);
                }}
                className={`rounded-lg border p-3 text-left transition ${
                  fundingMode === "LUMP_SUM"
                    ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Capital inicial único
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Empezás con un monto inicial fijo (ej. US$ 10,000).
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFundingMode("MONTHLY");
                  setPreviewStudy(null);
                }}
                className={`rounded-lg border p-3 text-left transition ${
                  fundingMode === "MONTHLY"
                    ? "border-[var(--positive)] bg-[var(--positive-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Aporte mensual (DCA)
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Sumás liquidez cada mes (ej. US$ 100/mes) siguiendo la app.
                </p>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                  Nombre de la cartera
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                />
              </label>

              {fundingMode === "LUMP_SUM" ? (
                <label>
                  <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Capital inicial (USD)
                  </span>
                  <input
                    type="number"
                    min={100}
                    max={10000000}
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                  {isArs && ccl > 0 && (
                    <span className="mt-1 block font-mono text-[10px] text-[var(--text-muted)]">
                      ≈ {formatArs((Number(initialBalance) || 0) * ccl)} al CCL
                    </span>
                  )}
                </label>
              ) : (
                <label>
                  <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Aporte mensual (USD/mes)
                  </span>
                  <input
                    type="number"
                    min={20}
                    max={100000}
                    value={monthlyContributionUsd}
                    onChange={(e) => {
                      setMonthlyContributionUsd(Number(e.target.value));
                      setPreviewStudy(null);
                    }}
                    className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {[50, 100, 200, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setMonthlyContributionUsd(amt);
                          setPreviewStudy(null);
                        }}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                          monthlyContributionUsd === amt
                            ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                  {isArs && ccl > 0 && (
                    <span className="mt-1 block font-mono text-[10px] text-[var(--text-muted)]">
                      ≈ {formatArs((Number(monthlyContributionUsd) || 0) * ccl)}/mes al CCL
                    </span>
                  )}
                </label>
              )}
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
              {!isSimple && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      Reserva mínima de liquidez: <strong className="font-mono">{minCashReservePct}%</strong> en USD
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={60}
                      step={5}
                      value={minCashReservePct}
                      onChange={(e) => {
                        setMinCashReservePct(Number(e.target.value));
                        setPreviewStudy(null);
                      }}
                      className="w-40 accent-[var(--brand-accent)]"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Evita quedarse sin efectivo al instante: la app solo compra cuando aparece una
                    oportunidad real y te explica qué precio espera.
                  </p>
                </>
              )}

              <div
                className={`flex flex-col gap-3 ${
                  isSimple ? "" : "mt-3 border-t border-[var(--border-subtle)] pt-3"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={previewLoading || symbols.length === 0}
                    onClick={() => void handlePreviewSimulation()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    {previewLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Analizando oportunidades año por año...
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        Simular años anteriores (2024–2026)
                      </>
                    )}
                  </button>

                  {previewStudy && (
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {previewStudy.annualBacktests.length} año(s) simulados ·{" "}
                      {previewStudy.opportunities.length} activos analizados
                    </span>
                  )}
                </div>

                {previewStudy && (
                  <div className="pt-1">
                    <CreationStudyReport
                      portfolioName={name.trim() || "Tu cartera"}
                      initialCapitalUsd={Math.max(100, Number(initialBalance) || 10000)}
                      study={previewStudy}
                      currencyMode={currencyMode}
                      argMacro={argMacro}
                      experienceLevel={experienceLevel}
                      compact
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-3 py-2 text-xs text-[var(--negative)]">
              <span>{error}</span>
              {errorCode === "AUTH_REQUIRED" && onRequireAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireAuth();
                  }}
                  className="rounded-md bg-[var(--cta-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
                >
                  Iniciar sesión
                </button>
              )}
              {errorCode === "PRO_REQUIRED" && onRequireUpgrade && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireUpgrade("carteras personalizadas ilimitadas");
                  }}
                  className="rounded-md bg-[var(--positive)] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                >
                  Pasar a Pro
                </button>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || symbols.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analizando...
                </>
              ) : (
                "Crear Cartera"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
