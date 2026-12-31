"use client";

import React from "react";
import {
  Activity,
  Briefcase,
  Coins,
  LayoutGrid,
  Plus,
  Settings,
  X,
} from "lucide-react";
import type { ArgentinaMacroData, CurrencyMode } from "@/lib/argentina/cedears";
import { EXPERIENCE_LEVELS, ExperienceLevel } from "@/lib/ui/experience";

export type AppNavView = "PORTFOLIOS" | "PORTFOLIO" | "DIVIDENDS" | "RADAR";

interface AppSidebarProps {
  view: AppNavView;
  currencyMode: CurrencyMode;
  experienceLevel: ExperienceLevel;
  argMacro: ArgentinaMacroData | null;
  radarBadge?: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: AppNavView) => void;
  onOpenBuilder: () => void;
  onOpenSettings: () => void;
  onChangeExperience: (next: ExperienceLevel) => void;
}

export function AppSidebar({
  view,
  currencyMode,
  experienceLevel,
  argMacro,
  radarBadge,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenBuilder,
  onOpenSettings,
  onChangeExperience,
}: AppSidebarProps) {
  const navTo = (next: AppNavView) => {
    onNavigate(next);
    onCloseMobile();
  };

  const innerContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-5">
        <button
          type="button"
          onClick={() => navTo("PORTFOLIOS")}
          className="flex items-center gap-2.5 text-left"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 shrink-0 text-[var(--text-primary)]"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
            <line
              x1="12"
              y1="12"
              x2="18.2"
              y2="5.8"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          </svg>
          <div>
            <div className="text-[14px] font-bold leading-none tracking-tight text-[var(--text-primary)]">
              QuantRadar
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              {currencyMode === "ARS" ? "Argentina · Pesos" : "Internacional · USD"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Cerrar menú"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary CTA */}
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => {
            onOpenBuilder();
            onCloseMobile();
          }}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Armar mi Cartera
        </button>
      </div>

      {/* Navigation */}
      <nav className="mt-5 flex-1 space-y-1 px-3">
        <SidebarItem
          active={view === "PORTFOLIOS"}
          icon={<LayoutGrid className="h-4 w-4" />}
          label="Carteras"
          onClick={() => navTo("PORTFOLIOS")}
        />
        <SidebarItem
          active={view === "PORTFOLIO"}
          icon={<Briefcase className="h-4 w-4" />}
          label="Mi Cartera"
          onClick={() => navTo("PORTFOLIO")}
        />
        <SidebarItem
          active={view === "DIVIDENDS"}
          icon={<Coins className="h-4 w-4" />}
          label="Vivir de Dividendos"
          onClick={() => navTo("DIVIDENDS")}
        />
        {experienceLevel === "PRO" && (
          <SidebarItem
            active={view === "RADAR"}
            icon={<Activity className="h-4 w-4" />}
            label="Estudio de Mercado"
            badge={radarBadge && radarBadge > 0 ? radarBadge : undefined}
            onClick={() => navTo("RADAR")}
          />
        )}
      </nav>

      {/* Argentina Live Macro Card inside Sidebar */}
      {currencyMode === "ARS" && (
        <div className="mx-3 mb-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Macro Argentina
          </div>
          {argMacro ? (
            <div className="mt-2 space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between">
                <span className="font-sans text-[var(--text-secondary)]">Dólar CCL</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  ${argMacro.live.ccl.toLocaleString("es-AR", { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-sans text-[var(--text-secondary)]">Dólar MEP</span>
                <span className="font-medium text-[var(--text-primary)]">
                  ${argMacro.live.mep.toLocaleString("es-AR", { maximumFractionDigits: 0 })}
                </span>
              </div>
              {argMacro.annualMacro[2026] && (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5">
                  <span className="font-sans text-[var(--text-secondary)]">Inflación 2026</span>
                  <span className="font-semibold text-[var(--warning)]">
                    +{argMacro.annualMacro[2026].inflationPct.toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              Cargando CCL e inflación…
            </div>
          )}
        </div>
      )}

      {/* Footer: Experience Pill + Settings */}
      <div className="space-y-2 border-t border-[var(--border-subtle)] p-3">
        <div
          className="grid grid-cols-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
          role="group"
          aria-label="Nivel de experiencia"
        >
          {EXPERIENCE_LEVELS.map((lvl) => {
            const active = experienceLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                title={lvl.description}
                onClick={() => onChangeExperience(lvl.id)}
                className={`rounded-md py-1 text-[10.5px] font-medium transition ${
                  active
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {lvl.id === "BEGINNER" ? "Simple" : lvl.id === "INTERMEDIATE" ? "Mod." : "Pro"}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4 text-[var(--text-muted)]" />
          Configuración
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-card)] lg:flex lg:flex-col">
        {innerContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-[256px] max-w-[82vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl">
            {innerContent}
          </aside>
        </div>
      )}
    </>
  );
}

function SidebarItem({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg px-3 text-xs font-medium transition ${
        active
          ? "bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      }`}
    >
      <span className="flex items-center gap-2.5 truncate">
        <span className={active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"}>
          {icon}
        </span>
        {label}
      </span>
      {badge !== undefined && (
        <span className="rounded bg-[var(--positive-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--positive)]">
          {badge}
        </span>
      )}
    </button>
  );
}
