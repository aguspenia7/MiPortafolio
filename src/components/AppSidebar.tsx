"use client";

import React from "react";
import {
  Activity,
  Bell,
  Briefcase,
  Coins,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Radio,
  Settings,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import type { ArgentinaMacroData, CurrencyMode } from "@/lib/argentina/cedears";
import { AuthUserDTO, LAUNCH_FREE_MODE } from "@/lib/auth/plans";
import { EXPERIENCE_LEVELS, ExperienceLevel } from "@/lib/ui/experience";

export type AppNavView =
  | "PORTFOLIOS"
  | "LIVE_2027"
  | "MY_PORTFOLIOS"
  | "NOTIFICATIONS"
  | "PORTFOLIO"
  | "DIVIDENDS"
  | "RADAR"
  | "ADMIN";

interface AppSidebarProps {
  view: AppNavView;
  currencyMode: CurrencyMode;
  experienceLevel: ExperienceLevel;
  argMacro: ArgentinaMacroData | null;
  user: AuthUserDTO | null;
  canExplorePro?: boolean;
  radarBadge?: number;
  myPortfoliosCount?: number;
  unreadNotificationsCount?: number;
  activePortfolioIsPreset?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: AppNavView) => void;
  onOpenBuilder: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenUpgrade: (reason?: string) => void;
  onLogout: () => void;
  onChangeExperience: (next: ExperienceLevel) => void;
}

export function AppSidebar({
  view,
  currencyMode,
  experienceLevel,
  argMacro,
  user,
  canExplorePro,
  radarBadge,
  myPortfoliosCount,
  unreadNotificationsCount,
  activePortfolioIsPreset = true,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenBuilder,
  onOpenSettings,
  onOpenAuth,
  onOpenUpgrade,
  onLogout,
  onChangeExperience,
}: AppSidebarProps) {
  const isPro = Boolean(user?.isPro);
  const canExplore = canExplorePro ?? isPro;
  const isAdmin = Boolean(user?.isAdmin);

  const navTo = (next: AppNavView) => {
    onNavigate(next);
    onCloseMobile();
  };

  const innerContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-5">
        <button
          type="button"
          onClick={() => navTo("PORTFOLIOS")}
          className="flex items-center gap-2.5 text-left"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 shrink-0 text-white"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.6" />
            <polyline
              points="7 14.5 10.5 11 13 13 17 8.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="17" cy="8.5" r="1.4" fill="currentColor" />
          </svg>
          <div>
            <div className="text-[14px] font-bold leading-none tracking-tight text-white">
              MiPortafolio
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-zinc-400">
              {currencyMode === "ARS" ? "Argentina · Pesos" : "Internacional · USD"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/10 hover:text-white lg:hidden"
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
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-[#0b0d10] shadow-sm transition hover:bg-zinc-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Armar mi Cartera
        </button>
      </div>

      {/* Navigation */}
      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-3">
        <SidebarItem
          active={view === "PORTFOLIOS"}
          icon={<LayoutGrid className="h-4 w-4" />}
          label="Carteras"
          onClick={() => navTo("PORTFOLIOS")}
        />
        <SidebarItem
          active={view === "LIVE_2027"}
          icon={<Radio className="h-4 w-4" />}
          label="Carteras 2027"
          badge={canExplore ? "En vivo" : undefined}
          locked={!canExplore}
          onClick={() => navTo("LIVE_2027")}
        />
        <SidebarItem
          active={view === "MY_PORTFOLIOS" || (view === "PORTFOLIO" && !activePortfolioIsPreset)}
          icon={<Briefcase className="h-4 w-4" />}
          label="Mis Carteras"
          badge={myPortfoliosCount && myPortfoliosCount > 0 ? myPortfoliosCount : undefined}
          onClick={() => navTo("MY_PORTFOLIOS")}
        />
        <SidebarItem
          active={view === "NOTIFICATIONS"}
          icon={<Bell className="h-4 w-4" />}
          label="Notificaciones"
          badge={
            isPro && unreadNotificationsCount && unreadNotificationsCount > 0
              ? unreadNotificationsCount
              : undefined
          }
          locked={!isPro}
          onClick={() => navTo("NOTIFICATIONS")}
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
            badge={canExplore && radarBadge && radarBadge > 0 ? radarBadge : undefined}
            locked={!canExplore}
            onClick={() => navTo("RADAR")}
          />
        )}
        {isAdmin && (
          <SidebarItem
            active={view === "ADMIN"}
            icon={<Shield className="h-4 w-4" />}
            label="Admin"
            onClick={() => navTo("ADMIN")}
          />
        )}
      </nav>

      {/* Argentina Live Macro Card inside Sidebar */}
      {currencyMode === "ARS" && (
        <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Macro Argentina
          </div>
          {argMacro ? (
            <div className="mt-2 space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between">
                <span className="font-sans text-zinc-400">Dólar CCL</span>
                <span className="font-semibold text-white">
                  ${argMacro.live.ccl.toLocaleString("es-AR", { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-sans text-zinc-400">Dólar MEP</span>
                <span className="font-medium text-white">
                  ${argMacro.live.mep.toLocaleString("es-AR", { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-1.5 text-[11px] text-zinc-400">Cargando CCL y MEP…</div>
          )}
        </div>
      )}

      {/* User Account Card */}
      <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name || user.email}
                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 font-mono text-[10.5px] font-bold text-white">
                  {(user.name || user.email).slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-semibold text-white">
                  {user.name || user.email.split("@")[0]}
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                      isPro
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-white/10 text-zinc-300"
                    }`}
                  >
                    {user.isAdmin
                      ? "ADMIN · PRO"
                      : LAUNCH_FREE_MODE && user.plan !== "PRO"
                        ? "LANZAMIENTO · PRO"
                        : isPro
                          ? "PRO"
                          : "GRATIS"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onCloseMobile();
                }}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
            {!isPro && !LAUNCH_FREE_MODE && (
              <button
                type="button"
                onClick={() => {
                  onOpenUpgrade("MiPortafolio Pro");
                  onCloseMobile();
                }}
                className="flex h-7 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500/15 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <Sparkles className="h-3 w-3" />
                Pasar a Pro
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onOpenAuth();
              onCloseMobile();
            }}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 text-[11.5px] font-semibold text-white transition hover:bg-white/20"
          >
            <LogIn className="h-3.5 w-3.5" />
            Iniciar sesión / Crear cuenta
          </button>
        )}
      </div>

      {/* Footer: Experience Pill + Settings */}
      <div className="space-y-2 border-t border-white/10 p-3">
        <div
          className="grid grid-cols-3 rounded-lg border border-white/10 bg-white/[0.05] p-0.5"
          role="group"
          aria-label="Nivel de experiencia"
        >
          {EXPERIENCE_LEVELS.map((lvl) => {
            const active = experienceLevel === lvl.id;
            const proLocked = lvl.id === "PRO" && !canExplore;
            return (
              <button
                key={lvl.id}
                type="button"
                title={
                  proLocked
                    ? LAUNCH_FREE_MODE
                      ? "Creá tu cuenta gratis para activar Modo Pro"
                      : "Disponible en plan Pro"
                    : lvl.description
                }
                onClick={() => onChangeExperience(lvl.id)}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10.5px] transition ${
                  active
                    ? "bg-white font-semibold text-[#0b0d10] shadow-sm"
                    : "font-medium text-zinc-400 hover:text-white"
                }`}
              >
                {lvl.id === "BEGINNER" ? "Simple" : lvl.id === "INTERMEDIATE" ? "Mod." : "Pro"}
                {proLocked && <Lock className="h-2.5 w-2.5 opacity-70" />}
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
          className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
        >
          <Settings className="h-4 w-4 text-zinc-400" />
          Configuración
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] border-r border-white/10 bg-[#0b0d10] text-zinc-100 lg:flex lg:flex-col">
        {innerContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onCloseMobile} />
          <aside className="relative z-10 flex h-full w-[256px] max-w-[82vw] flex-col border-r border-white/10 bg-[#0b0d10] text-zinc-100 shadow-2xl">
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
  locked,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number | string;
  locked?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg px-3 text-xs font-medium transition ${
        active
          ? "bg-white/[0.12] font-semibold text-white"
          : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
      }`}
    >
      <span className="flex items-center gap-2.5 truncate">
        <span className={active ? "text-white" : "text-zinc-500"}>{icon}</span>
        {label}
      </span>
      {locked ? (
        <Lock className="h-3 w-3 shrink-0 text-zinc-500" />
      ) : (
        badge !== undefined && (
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
            {badge}
          </span>
        )
      )}
    </button>
  );
}
