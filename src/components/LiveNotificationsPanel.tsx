"use client";

import React, { useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { ArgentinaMacroData, CurrencyMode } from "@/lib/argentina/cedears";
import type { PortfolioNotificationItem } from "@/lib/paper/notifications";
import type { PortfolioLeaderboardCard } from "@/lib/paper/portfolio";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { PortfolioNotificationsList } from "./PortfolioNotificationsList";

interface LiveNotificationsPanelProps {
  notifications: PortfolioNotificationItem[];
  portfolios: PortfolioLeaderboardCard[];
  loading: boolean;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  experienceLevel?: ExperienceLevel;
  onRefresh: () => Promise<void>;
  onOpenPortfolio: (accountId: string) => void;
}

export function LiveNotificationsPanel({
  notifications,
  portfolios,
  loading,
  currencyMode = "USD",
  argMacro = null,
  experienceLevel = "INTERMEDIATE",
  onRefresh,
  onOpenPortfolio,
}: LiveNotificationsPanelProps) {
  const [scope, setScope] = useState<"ALL" | "CUSTOM" | "PRESET">("ALL");
  const [accountFilter, setAccountFilter] = useState<string>("ALL");

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (scope === "CUSTOM" && n.isPreset) return false;
      if (scope === "PRESET" && !n.isPreset) return false;
      if (accountFilter !== "ALL" && n.accountId !== accountFilter) return false;
      return true;
    });
  }, [notifications, scope, accountFilter]);

  const selectablePortfolios = useMemo(() => {
    return portfolios.filter((p) => {
      if (scope === "CUSTOM") return !p.isPreset;
      if (scope === "PRESET") return p.isPreset;
      return true;
    });
  }, [portfolios, scope]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Notificaciones en Vivo
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Cada compra, venta o rotación ejecutada automáticamente por tus carteras y las carteras modelo en vivo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-50 sm:self-auto"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Actualizar
        </button>
      </div>

      {/* Scope & portfolio selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs">
          {(
            [
              ["ALL", "Todas"],
              ["CUSTOM", "Mis Carteras"],
              ["PRESET", "Carteras 2027"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setScope(val);
                setAccountFilter("ALL");
              }}
              className={`rounded-md px-3 py-1 font-semibold transition ${
                scope === val
                  ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
        >
          <option value="ALL">Todas las carteras ({selectablePortfolios.length})</option>
          {selectablePortfolios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {loading && notifications.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-20 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />
          Cargando notificaciones en vivo…
        </div>
      ) : (
        <PortfolioNotificationsList
          notifications={filtered}
          showPortfolioBadge
          currencyMode={currencyMode}
          argMacro={argMacro}
          experienceLevel={experienceLevel}
          onOpenPortfolio={onOpenPortfolio}
          emptyMessage="No hay notificaciones para el filtro seleccionado."
        />
      )}
    </div>
  );
}
