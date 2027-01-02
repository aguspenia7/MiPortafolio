"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Bell,
  Loader2,
  Lock,
  LogIn,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
  formatUsdExact,
} from "@/lib/argentina/cedears";
import { AuthUserDTO, PRICING } from "@/lib/auth/plans";
import type { PortfolioLeaderboardCard } from "@/lib/paper/portfolio";
import { RISK_PROFILE_DEFAULTS, RiskProfile } from "@/lib/paper/presets";
import { getAssetProfile } from "@/lib/portfolio/fundamentals";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogoStack } from "./AssetLogo";

interface MyPortfoliosPanelProps {
  portfolios: PortfolioLeaderboardCard[];
  byAccountTradeCount: Record<string, number>;
  rebalancing: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  user?: AuthUserDTO | null;
  onOpenAuth?: () => void;
  onOpenUpgrade?: (reason?: string) => void;
  onCreateNew: () => void;
  onOpenPortfolio: (
    accountId: string,
    opts?: { initialTab?: "PLAN" | "NOTIFICATIONS" },
  ) => void;
  onEditPortfolio: (portfolio: PortfolioLeaderboardCard) => void;
  onDeletePortfolio: (accountId: string) => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

export function MyPortfoliosPanel({
  portfolios,
  byAccountTradeCount,
  rebalancing,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  user = null,
  onOpenAuth,
  onOpenUpgrade,
  onCreateNew,
  onOpenPortfolio,
  onEditPortfolio,
  onDeletePortfolio,
  onRefreshAll,
}: MyPortfoliosPanelProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const customs = portfolios.filter((p) => !p.isPreset);
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 1;
  const isSimple = experienceLevel === "BEGINNER";
  const isPro = Boolean(user?.isPro);
  const freeLimitReached =
    Boolean(user) && !isPro && customs.length >= PRICING.freeMaxCustomPortfolios;

  const handleDelete = async (p: PortfolioLeaderboardCard) => {
    if (!window.confirm(`¿Eliminar la cartera "${p.name}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    setDeletingId(p.id);
    try {
      await onDeletePortfolio(p.id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Mis Carteras ({customs.length})
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Creá todas las carteras personalizadas que quieras, editalas cuando necesites y revisá sus notificaciones de compra y venta en vivo.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefreshAll()}
            disabled={rebalancing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            {rebalancing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Actualizar
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Crear nueva cartera
          </button>
        </div>
      </div>

      {freeLimitReached && onOpenUpgrade && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-[var(--positive-soft)] px-4 py-3 text-xs">
          <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--positive)]" />
            Usaste {customs.length} de {PRICING.freeMaxCustomPortfolios} cartera incluida en el plan
            Gratis. Pasate a Pro para crear carteras ilimitadas.
          </span>
          <button
            type="button"
            onClick={() => onOpenUpgrade("carteras personalizadas ilimitadas")}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3.5 text-[11px] font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
          >
            <Sparkles className="h-3 w-3" />
            Pasar a Pro
          </button>
        </div>
      )}

      {!user ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-20 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm">
            <LogIn className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-bold text-[var(--text-primary)]">
            Iniciá sesión gratis para crear y guardar tu cartera
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            Con una cuenta gratuita podés armar hasta 1 cartera personalizada. Con Pro creás
            carteras ilimitadas y activás las notificaciones en vivo.
          </p>
          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
            >
              <LogIn className="h-4 w-4" />
              Iniciar sesión / Crear cuenta
            </button>
          )}
        </div>
      ) : customs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-20 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm">
            <Plus className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-bold text-[var(--text-primary)]">
            Todavía no creaste ninguna cartera propia
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            Elegí tus empresas favoritas, definí si entrás con un capital único o un aporte mensual, y dejá que MiPortafolio te avise cada compra y venta en vivo.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
          >
            <Plus className="h-4 w-4" />
            Armar mi primera cartera
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {customs.map((p) => {
            const risk =
              RISK_PROFILE_DEFAULTS[p.riskProfile as RiskProfile] ??
              RISK_PROFILE_DEFAULTS.MODERADO;
            const isUp = p.summary.totalReturnPct >= 0;
            const alertsCount = byAccountTradeCount[p.id] ?? 0;
            const companiesText =
              p.symbols.length === 0
                ? "Diversificada"
                : p.symbols
                    .slice(0, 3)
                    .map((s) => getAssetProfile(s).companyName)
                    .join(", ") + (p.symbols.length > 3 ? " y más" : "");

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-[0_1px_2px_rgba(11,13,16,0.03)] transition hover:border-[var(--border-strong)]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                        {risk.label}
                      </span>
                      {p.monthlyContributionUsd > 0 && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--positive)]">
                          US$ {p.monthlyContributionUsd}/mes
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                      {p.symbols.length} activos
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-bold tracking-tight text-[var(--text-primary)]">
                    {p.name}
                  </h3>
                  {p.description && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {p.description}
                    </p>
                  )}

                  <div
                    className={`mt-4 rounded-xl border p-3.5 ${
                      isUp
                        ? "border-emerald-500/20 bg-emerald-500/[0.06]"
                        : "border-red-500/20 bg-red-500/[0.06]"
                    }`}
                  >
                    <div className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                      Valor actual en vivo
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {isArs
                          ? formatArs(p.summary.equityUsd * ccl)
                          : formatUsdExact(p.summary.equityUsd)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                          isUp
                            ? "bg-emerald-500/15 text-[var(--positive)]"
                            : "bg-red-500/15 text-[var(--negative)]"
                        }`}
                      >
                        {isUp ? "+" : ""}
                        {p.summary.totalReturnPct.toFixed(1)}% USD
                      </span>
                    </div>
                    {isArs && (
                      <div className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        ({formatUsdExact(p.summary.equityUsd)}) · Efectivo {p.summary.cashPct.toFixed(0)}%
                      </div>
                    )}
                    {!isArs && !isSimple && (
                      <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {p.summary.openCount} abiertas · Efectivo {p.summary.cashPct.toFixed(0)}%
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2.5">
                    <AssetLogoStack symbols={p.symbols} max={5} />
                    <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                      {companiesText}
                    </span>
                  </div>
                </div>

                {/* Crystal-clear management actions */}
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenPortfolio(p.id, { initialTab: "PLAN" })}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
                  >
                    Ver cartera
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenPortfolio(p.id, { initialTab: "NOTIFICATIONS" })}
                    title="Ver notificaciones de esta cartera"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {alertsCount > 0 && (
                      <span className="rounded-full bg-[var(--positive)] px-1.5 py-0.2 font-mono text-[9.5px] font-bold text-white">
                        {alertsCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditPortfolio(p)}
                    title="Editar cartera"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === p.id}
                    onClick={() => void handleDelete(p)}
                    title="Eliminar cartera"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)] hover:text-[var(--negative)] disabled:opacity-50"
                  >
                    {deletingId === p.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
