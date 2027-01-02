"use client";

import React from "react";
import { Check, KeyRound, Lock, Sparkles, UserPlus } from "lucide-react";
import type { CurrencyMode } from "@/lib/argentina/cedears";
import { PRICING } from "@/lib/auth/plans";

interface ProGateCardProps {
  title: string;
  description: string;
  highlights: string[];
  currencyMode: CurrencyMode;
  isLaunchFree?: boolean;
  isAuthenticated?: boolean;
  onUnlock: () => void;
}

export function ProGateCard({
  title,
  description,
  highlights,
  currencyMode,
  isLaunchFree = false,
  isAuthenticated = false,
  onUnlock,
}: ProGateCardProps) {
  const showLaunchFree = isLaunchFree && !isAuthenticated;
  const isArs = currencyMode === "ARS";
  const priceText = isArs
    ? `ARS $${PRICING.monthlyArs.toLocaleString("es-AR")}/mes (US$ ${PRICING.monthlyUsd})`
    : `US$ ${PRICING.monthlyUsd}/mes (ARS $${PRICING.monthlyArs.toLocaleString("es-AR")})`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center px-4 py-14 lg:py-20">
      <div className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--positive-soft)] text-[var(--positive)]">
          {showLaunchFree ? <Sparkles className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
        </div>

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--positive-soft)] px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--positive)]">
          <Sparkles className="h-3 w-3" />
          {showLaunchFree ? "Acceso Lanzamiento · 100% Gratis" : "Exclusivo Plan Pro"}
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
          {showLaunchFree
            ? `Creá tu cuenta gratis en 10 segundos para desbloquear ${title} sin tarjeta y probar todas las herramientas Pro durante el lanzamiento.`
            : description}
        </p>

        <ul className="mx-auto mt-5 grid max-w-md grid-cols-1 gap-2 text-left text-xs text-[var(--text-primary)]">
          {highlights.map((h) => (
            <li
              key={h}
              className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2"
            >
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--positive)]" />
              <span>{h}</span>
            </li>
          ))}
        </ul>

        {!showLaunchFree && (
          <div className="mt-6 font-mono text-xs font-medium text-[var(--text-muted)]">
            {priceText}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onUnlock}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
          >
            {showLaunchFree ? (
              <>
                <UserPlus className="h-3.5 w-3.5" />
                Crear cuenta gratis
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Desbloquear Pro
              </>
            )}
          </button>
          {!showLaunchFree && (
            <button
              type="button"
              onClick={onUnlock}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Tengo un código
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
