"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, Loader2, Plus, Save, Wallet, X } from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
} from "@/lib/argentina/cedears";
import type { PaperPortfolioState } from "@/lib/paper/portfolio";
import {
  EXPANDED_ASSET_CATALOG,
  INVESTOR_STRATEGY_LIST,
  InvestorStrategyId,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";

export interface EditablePortfolioTarget {
  id: string;
  name: string;
  description: string;
  symbols: string[];
  riskProfile: string;
  investorStrategy: string;
  minCashReservePct: number;
  monthlyContributionUsd?: number;
}

interface PortfolioEditModalProps {
  open: boolean;
  portfolio: EditablePortfolioTarget | null;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onClose: () => void;
  onSaved: (updated: PaperPortfolioState) => Promise<void>;
}

const RISK_OPTIONS: RiskProfile[] = ["CONSERVADOR", "MODERADO", "AGRESIVO"];

export function PortfolioEditModal({
  open,
  portfolio,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onClose,
  onSaved,
}: PortfolioEditModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [symbols, setSymbols] = useState<string[]>([]);
  const [riskProfile, setRiskProfile] = useState<RiskProfile>("MODERADO");
  const [investorStrategy, setInvestorStrategy] =
    useState<InvestorStrategyId>("BALANCED_QUANT");
  const [minCashReservePct, setMinCashReservePct] = useState(20);
  const [fundingMode, setFundingMode] = useState<"LUMP_SUM" | "MONTHLY">("LUMP_SUM");
  const [monthlyUsd, setMonthlyUsd] = useState(100);
  const [customTicker, setCustomTicker] = useState("");
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogSector, setCatalogSector] = useState(
    EXPANDED_ASSET_CATALOG[0]?.sector ?? "Salud & Farma",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSimple = experienceLevel === "BEGINNER";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 0;

  useEffect(() => {
    if (!open || !portfolio) return;
    setName(portfolio.name);
    setDescription(portfolio.description);
    setSymbols([...portfolio.symbols]);
    const validRisk: RiskProfile =
      portfolio.riskProfile === "CONSERVADOR" || portfolio.riskProfile === "AGRESIVO"
        ? portfolio.riskProfile
        : "MODERADO";
    setRiskProfile(validRisk);
    setInvestorStrategy(
      (portfolio.investorStrategy as InvestorStrategyId) || "BALANCED_QUANT",
    );
    setMinCashReservePct(portfolio.minCashReservePct ?? 20);
    const m = portfolio.monthlyContributionUsd ?? 0;
    setFundingMode(m > 0 ? "MONTHLY" : "LUMP_SUM");
    setMonthlyUsd(m > 0 ? m : 100);
    setCustomTicker("");
    setError(null);
  }, [open, portfolio]);

  if (!open || !portfolio) return null;

  const handleAddTicker = () => {
    const clean = customTicker.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
    if (!clean) return;
    if (symbols.length >= 15) {
      setError("Máximo 15 activos por cartera.");
      return;
    }
    if (!symbols.includes(clean)) {
      setSymbols((prev) => [...prev, clean]);
    }
    setCustomTicker("");
    setError(null);
  };

  const handleToggleSymbol = (sym: string) => {
    if (symbols.includes(sym)) {
      if (symbols.length <= 1) {
        setError("La cartera debe tener al menos 1 empresa o activo.");
        return;
      }
      setSymbols((prev) => prev.filter((s) => s !== sym));
    } else {
      if (symbols.length >= 15) {
        setError("Máximo 15 activos por cartera.");
        return;
      }
      setSymbols((prev) => [...prev, sym]);
    }
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Escribí un nombre de al menos 2 caracteres.");
      return;
    }
    if (symbols.length === 0) {
      setError("Agregá al menos 1 activo a tu cartera.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/portfolios/${encodeURIComponent(portfolio.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          symbols,
          riskProfile,
          investorStrategy,
          minCashReservePct,
          monthlyContributionUsd:
            fundingMode === "MONTHLY" ? Math.max(20, Math.round(monthlyUsd || 100)) : 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudieron guardar los cambios.");
        return;
      }
      await onSaved(json as PaperPortfolioState);
      onClose();
    } catch {
      setError("Error de red al guardar los cambios.");
    } finally {
      setSaving(false);
    }
  };

  const activeSectorItems =
    EXPANDED_ASSET_CATALOG.find((g) => g.sector === catalogSector)?.items ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Editar cartera
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Modificá el nombre, las empresas, el riesgo o el aporte mensual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 text-xs">
          {error && (
            <div className="rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-3.5 py-2.5 text-xs text-[var(--negative)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                Nombre de la cartera
              </span>
              <input
                type="text"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-card)]"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                Descripción (opcional)
              </span>
              <input
                type="text"
                value={description}
                maxLength={260}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Mis acciones favoritas para largo plazo"
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-card)]"
              />
            </label>
          </div>

          {/* Active symbols */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                Empresas y activos ({symbols.length}/15)
              </span>
              <button
                type="button"
                onClick={() => setShowCatalog((v) => !v)}
                className="text-[11px] font-semibold text-[var(--brand-accent)] hover:underline"
              >
                {showCatalog ? "Ocultar catálogo" : "Explorar catálogo"}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              {symbols.map((sym) => (
                <span
                  key={sym}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--text-primary)]"
                >
                  <AssetLogo symbol={sym} size="xs" />
                  {sym}
                  <button
                    type="button"
                    onClick={() => handleToggleSymbol(sym)}
                    className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--negative)]"
                    aria-label={`Quitar ${sym}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={customTicker}
                onChange={(e) => setCustomTicker(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTicker();
                  }
                }}
                placeholder="Agregar ticker (ej. NVDA, KO, YPF)"
                className="h-9 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
              />
              <button
                type="button"
                onClick={handleAddTicker}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-3.5 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            </div>

            {showCatalog && (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {EXPANDED_ASSET_CATALOG.map((grp) => (
                    <button
                      key={grp.sector}
                      type="button"
                      onClick={() => setCatalogSector(grp.sector)}
                      className={`rounded-md px-2 py-1 text-[10.5px] font-semibold transition ${
                        catalogSector === grp.sector
                          ? "bg-[var(--cta-bg)] text-[var(--cta-text)]"
                          : "bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {grp.sector}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeSectorItems.map((it) => {
                    const selected = symbols.includes(it.symbol);
                    return (
                      <button
                        key={it.symbol}
                        type="button"
                        onClick={() => handleToggleSymbol(it.symbol)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition ${
                          selected
                            ? "border-[var(--positive)] bg-[var(--positive-soft)] font-semibold text-[var(--positive)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <AssetLogo symbol={it.symbol} size="xs" />
                        <span>{it.name}</span>
                        <span className="font-mono text-[9.5px] opacity-75">{it.symbol}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Funding mode */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-[var(--text-primary)]">
              Modalidad de aporte
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFundingMode("LUMP_SUM")}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                  fundingMode === "LUMP_SUM"
                    ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                }`}
              >
                <Wallet className="h-4 w-4 text-[var(--text-primary)]" />
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    Capital inicial único
                  </div>
                  <div className="text-[10.5px] text-[var(--text-secondary)]">
                    Una sola entrada al inicio
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFundingMode("MONTHLY")}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                  fundingMode === "MONTHLY"
                    ? "border-[var(--positive)] bg-[var(--positive-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                }`}
              >
                <CalendarClock className="h-4 w-4 text-[var(--positive)]" />
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    Aporte mensual
                  </div>
                  <div className="text-[10.5px] text-[var(--text-secondary)]">
                    Sumar liquidez cada mes
                  </div>
                </div>
              </button>
            </div>
            {fundingMode === "MONTHLY" && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  USD/mes:
                </span>
                {[50, 100, 200, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setMonthlyUsd(amt)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      monthlyUsd === amt
                        ? "border-[var(--text-primary)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
                <input
                  type="number"
                  min={20}
                  max={100000}
                  value={monthlyUsd}
                  onChange={(e) => setMonthlyUsd(Math.max(20, Number(e.target.value) || 0))}
                  className="h-7 w-20 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 font-mono text-[11px] text-[var(--text-primary)] outline-none"
                />
                {isArs && ccl > 0 && (
                  <span className="ml-auto font-mono text-[10.5px] text-[var(--text-secondary)]">
                    ≈ {formatArs(monthlyUsd * ccl)}/mes
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Risk & Strategy */}
          <div className="space-y-3">
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold text-[var(--text-primary)]">
                Perfil de riesgo
              </span>
              <div className="grid grid-cols-3 gap-2">
                {RISK_OPTIONS.map((r) => {
                  const meta = RISK_PROFILE_DEFAULTS[r];
                  const active = riskProfile === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRiskProfile(r);
                        setMinCashReservePct(meta.minCashReservePct);
                      }}
                      className={`rounded-lg border px-2 py-2 text-center text-[11px] font-semibold transition ${
                        active
                          ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--text-primary)]">
                  Reserva mínima en efectivo
                </span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {minCashReservePct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={minCashReservePct}
                onChange={(e) => setMinCashReservePct(Number(e.target.value))}
                className="w-full accent-[var(--text-primary)]"
              />
            </div>

            {!isSimple && (
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Estrategia de inversión
                </span>
                <select
                  value={investorStrategy}
                  onChange={(e) =>
                    setInvestorStrategy(e.target.value as InvestorStrategyId)
                  }
                  className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] outline-none"
                >
                  {INVESTOR_STRATEGY_LIST.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.guru})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Guardando…
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Guardar cambios
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
