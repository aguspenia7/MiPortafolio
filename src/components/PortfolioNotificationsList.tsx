"use client";

import React, { useMemo, useState } from "react";
import { ArrowRightLeft, Bell, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
  formatUsdExact,
} from "@/lib/argentina/cedears";
import {
  PortfolioNotificationItem,
  formatRelativeTimeEs,
  formatShareQty,
} from "@/lib/paper/notifications";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";

interface PortfolioNotificationsListProps {
  notifications: PortfolioNotificationItem[];
  showPortfolioBadge?: boolean;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  experienceLevel?: ExperienceLevel;
  onOpenPortfolio?: (accountId: string) => void;
  emptyMessage?: string;
}

export function PortfolioNotificationsList({
  notifications,
  showPortfolioBadge = false,
  currencyMode = "USD",
  argMacro = null,
  experienceLevel = "INTERMEDIATE",
  onOpenPortfolio,
  emptyMessage = "Todavía no hay compras ni ventas registradas en vivo para esta cartera.",
}: PortfolioNotificationsListProps) {
  const [filter, setFilter] = useState<"TRADES" | "ALL">("TRADES");
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 1;
  const isSimple = experienceLevel === "BEGINNER";

  const tradeItems = useMemo(
    () =>
      notifications.filter(
        (n) => n.kind === "BUY" || n.kind === "SELL" || n.kind === "ROTATE",
      ),
    [notifications],
  );

  const visible = filter === "TRADES" ? tradeItems : notifications;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setFilter("TRADES")}
            className={`rounded-md px-3 py-1 font-semibold transition ${
              filter === "TRADES"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            Compras y ventas ({tradeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`rounded-md px-3 py-1 font-semibold transition ${
              filter === "ALL"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            Toda la actividad ({notifications.length})
          </button>
        </div>

        <span className="text-[11px] text-[var(--text-muted)]">
          Mostrando {visible.length} notificación{visible.length === 1 ? "" : "es"}
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-14 text-center">
          <Bell className="h-5 w-5 text-[var(--text-muted)]" />
          <p className="text-xs font-medium text-[var(--text-primary)]">{emptyMessage}</p>
          <p className="max-w-md text-[11px] text-[var(--text-secondary)]">
            Cuando la app detecte una oportunidad real y compre o venda una empresa, va a aparecer acá al instante con el horario, la cantidad y el monto exacto.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
          {visible.map((item) => {
            const isBuy = item.kind === "BUY";
            const isSell = item.kind === "SELL";
            const isRotate = item.kind === "ROTATE";
            const isTrade = isBuy || isSell || isRotate;
            const qtyLabel =
              item.quantity !== null && item.quantity > 0
                ? formatShareQty(item.quantity, item.symbol)
                : "";
            const exactDate = new Date(item.createdAt).toLocaleString("es-AR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            });

            const badgeMeta = isBuy
              ? {
                  label: "Compra",
                  cls: "bg-emerald-500/15 text-[var(--positive)]",
                  ring: "border-emerald-500/40",
                }
              : isSell
                ? {
                    label: "Venta",
                    cls: "bg-red-500/15 text-[var(--negative)]",
                    ring: "border-red-500/40",
                  }
                : isRotate
                  ? {
                      label: "Rotación",
                      cls: "bg-amber-500/15 text-[var(--warning)]",
                      ring: "border-amber-500/40",
                    }
                  : item.kind === "ROLLOVER"
                    ? {
                        label: "Ciclo anual",
                        cls: "bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]",
                        ring: "border-[var(--border-subtle)]",
                      }
                    : {
                        label: "Revisión",
                        cls: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
                        ring: "border-[var(--border-subtle)]",
                      };

            return (
              <div
                key={item.id}
                className="flex flex-col gap-2.5 px-4 py-3.5 transition hover:bg-[var(--bg-hover)] sm:flex-row sm:items-start sm:justify-between sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {item.symbol ? (
                    <div className="relative shrink-0">
                      <AssetLogo
                        symbol={item.symbol}
                        size="md"
                        className={`border-2 ${badgeMeta.ring}`}
                      />
                    </div>
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                      {isRotate ? (
                        <ArrowRightLeft className="h-4 w-4" />
                      ) : isBuy ? (
                        <TrendingUp className="h-4 w-4 text-[var(--positive)]" />
                      ) : isSell ? (
                        <TrendingDown className="h-4 w-4 text-[var(--negative)]" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeMeta.cls}`}
                      >
                        {badgeMeta.label}
                      </span>
                      <span className="text-[13px] font-bold text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      {showPortfolioBadge && (
                        <button
                          type="button"
                          onClick={() => onOpenPortfolio?.(item.accountId)}
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        >
                          {item.accountName}
                        </button>
                      )}
                    </div>

                    {isTrade && (qtyLabel || item.amountUsd !== null) && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs tabular-nums">
                        {qtyLabel && (
                          <span className="font-semibold text-[var(--text-primary)]">
                            {qtyLabel}
                          </span>
                        )}
                        {item.amountUsd !== null && (
                          <span className="text-[var(--text-secondary)]">
                            {isArs
                              ? `${formatArs(item.amountUsd * ccl)} (${formatUsdExact(item.amountUsd)})`
                              : formatUsdExact(item.amountUsd)}
                          </span>
                        )}
                        {!isSimple && item.priceUsd !== null && item.priceUsd > 0 && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            @ US$ {item.priceUsd.toFixed(2)}
                          </span>
                        )}
                        {item.pnlPct !== null && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                              (item.pnlUsd ?? 0) >= 0
                                ? "bg-emerald-500/15 text-[var(--positive)]"
                                : "bg-red-500/15 text-[var(--negative)]"
                            }`}
                          >
                            {(item.pnlUsd ?? 0) >= 0 ? "+" : ""}
                            {item.pnlPct.toFixed(1)}%
                            {item.pnlUsd !== null
                              ? ` · ${(item.pnlUsd ?? 0) >= 0 ? "+" : "-"}${formatUsdExact(item.pnlUsd)}`
                              : ""}
                          </span>
                        )}
                      </div>
                    )}

                    <p
                      className={`mt-1 text-[11px] leading-snug text-[var(--text-secondary)] ${
                        isSimple ? "line-clamp-1" : ""
                      }`}
                    >
                      {item.detail}
                    </p>
                  </div>
                </div>

                <div
                  className="shrink-0 pl-12 font-mono text-[11px] text-[var(--text-muted)] sm:pl-0 sm:text-right"
                  title={exactDate}
                >
                  <div className="font-semibold text-[var(--text-secondary)]">
                    {formatRelativeTimeEs(item.createdAt)}
                  </div>
                  {!isSimple && (
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {exactDate}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
