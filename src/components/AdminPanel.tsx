"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Users,
} from "lucide-react";

interface AdminUserRow {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  plan: "FREE" | "PRO";
  planExpiresAt: string | null;
  isPro: boolean;
  hasGoogle: boolean;
  hasPassword: boolean;
  portfoliosCount: number;
  createdAt: string;
}

interface AdminCodeRow {
  id: string;
  code: string;
  durationDays: number;
  maxUses: number;
  usedCount: number;
  note: string | null;
  active: boolean;
  createdAt: string;
}

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    proUsers: number;
    activeCodes: number;
    customPortfolios: number;
  };
  users: AdminUserRow[];
  codes: AdminCodeRow[];
}

export function AdminPanel({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [busyCodeId, setBusyCodeId] = useState<string | null>(null);

  const [newCode, setNewCode] = useState("");
  const [durationDays, setDurationDays] = useState<number>(30);
  const [maxUses, setMaxUses] = useState<number>(1);
  const [note, setNote] = useState("");
  const [creatingCode, setCreatingCode] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview");
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo cargar el panel.");
        return;
      }
      setData(json as AdminOverviewData);
    } catch {
      setError("Error de red cargando administración.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.name ?? "").toLowerCase().includes(q),
    );
  }, [data, userSearch]);

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCode(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newCode.trim() || undefined,
          durationDays,
          maxUses,
          note: note.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo crear el código.");
        return;
      }
      setNewCode("");
      setNote("");
      onToast(`Código creado: ${json.code.code}`);
      await loadOverview();
    } catch {
      setError("Error de red creando código.");
    } finally {
      setCreatingCode(false);
    }
  };

  const handleToggleCode = async (code: AdminCodeRow) => {
    setBusyCodeId(code.id);
    try {
      const res = await fetch(`/api/admin/codes/${encodeURIComponent(code.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !code.active }),
      });
      if (res.ok) {
        onToast(`Código ${code.code} ${!code.active ? "reactivado" : "revocado"}.`);
        await loadOverview();
      }
    } finally {
      setBusyCodeId(null);
    }
  };

  const handleUpdateUserPlan = async (
    u: AdminUserRow,
    plan: "FREE" | "PRO",
    days?: number,
  ) => {
    setBusyUserId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, durationDays: days }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo actualizar el usuario.");
        return;
      }
      onToast(
        `${u.email} ahora está en plan ${
          plan === "FREE" ? "Gratis" : days === 0 ? "Pro ilimitado" : `Pro (${days} días)`
        }.`,
      );
      await loadOverview();
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading && !data) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center py-28 text-xs text-[var(--text-secondary)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Cargando panel de administración…
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--positive)]">
            <Shield className="h-3.5 w-3.5" />
            Administración
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Usuarios, Planes y Códigos Pro
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Activá usuarios Pro manualmente o generá códigos de acceso con vencimiento y límite de usos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Actualizar
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-4 py-2.5 text-xs text-[var(--negative)]">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Usuarios totales" value={String(data.stats.totalUsers)} />
            <Kpi label="Usuarios Pro" value={String(data.stats.proUsers)} positive />
            <Kpi label="Códigos activos" value={String(data.stats.activeCodes)} />
            <Kpi label="Carteras custom" value={String(data.stats.customPortfolios)} />
          </div>

          {/* Create & list promo codes */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <KeyRound className="h-4 w-4 text-[var(--positive)]" />
              Códigos de Activación Pro
            </div>

            <form
              onSubmit={handleCreateCode}
              className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-xs sm:grid-cols-2 lg:grid-cols-5"
            >
              <label className="block">
                <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                  Código (opcional)
                </span>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="Auto (PRO-XXXX)"
                  className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs uppercase text-[var(--text-primary)] outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Duración</span>
                <select
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value={30}>30 días (1 mes)</option>
                  <option value={90}>90 días (3 meses)</option>
                  <option value={365}>365 días (1 año)</option>
                  <option value={0}>Sin vencimiento</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                  Usos máximos
                </span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={maxUses}
                  onChange={(e) => setMaxUses(Math.max(1, Number(e.target.value) || 1))}
                  className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Nota</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ej: Pago MP Juan"
                  className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] outline-none"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creatingCode}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-50"
                >
                  {creatingCode ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Generar código
                </button>
              </div>
            </form>

            {data.codes.length === 0 ? (
              <p className="mt-4 py-4 text-center text-xs text-[var(--text-muted)]">
                Todavía no generaste códigos Pro.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs tabular-nums">
                  <thead className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                    <tr>
                      <th className="pb-2">Código</th>
                      <th className="pb-2">Duración</th>
                      <th className="pb-2">Usos</th>
                      <th className="pb-2">Nota</th>
                      <th className="pb-2">Estado</th>
                      <th className="pb-2 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.codes.map((c) => {
                      const exhausted = c.usedCount >= c.maxUses;
                      return (
                        <tr key={c.id}>
                          <td className="py-2.5">
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[var(--text-primary)]">
                              {c.code}
                              <button
                                type="button"
                                onClick={() => void handleCopy(c.id, c.code)}
                                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                                title="Copiar código"
                              >
                                {copiedId === c.id ? (
                                  <Check className="h-3 w-3 text-[var(--positive)]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </span>
                          </td>
                          <td className="py-2.5 text-[var(--text-secondary)]">
                            {c.durationDays === 0 ? "Sin vencimiento" : `${c.durationDays} días`}
                          </td>
                          <td className="py-2.5 font-mono text-[var(--text-secondary)]">
                            {c.usedCount}/{c.maxUses}
                          </td>
                          <td className="py-2.5 text-[var(--text-secondary)]">{c.note || "—"}</td>
                          <td className="py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                !c.active
                                  ? "bg-[var(--negative-soft)] text-[var(--negative)]"
                                  : exhausted
                                    ? "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                                    : "bg-[var(--positive-soft)] text-[var(--positive)]"
                              }`}
                            >
                              {!c.active ? "Revocado" : exhausted ? "Agotado" : "Activo"}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busyCodeId === c.id}
                              onClick={() => void handleToggleCode(c)}
                              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                            >
                              {c.active ? "Revocar" : "Reactivar"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Users list */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Users className="h-4 w-4 text-[var(--text-secondary)]" />
                Usuarios Registrados ({filteredUsers.length})
              </div>

              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar por email o nombre..."
                  className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-9 pr-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs tabular-nums">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <tr>
                    <th className="pb-2">Usuario</th>
                    <th className="pb-2">Acceso</th>
                    <th className="pb-2">Plan</th>
                    <th className="pb-2">Vencimiento</th>
                    <th className="pb-2">Carteras</th>
                    <th className="pb-2 text-right">Acciones rápidas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {u.name || "Sin nombre"}
                          </span>
                          {u.role === "ADMIN" && (
                            <span className="rounded bg-[var(--brand-accent-soft)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--brand-accent)]">
                              ADMIN
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          {u.email}
                        </div>
                      </td>
                      <td className="py-3 text-[11px] text-[var(--text-secondary)]">
                        {u.hasGoogle && u.hasPassword
                          ? "Email + Google"
                          : u.hasGoogle
                            ? "Google"
                            : "Email"}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                            u.isPro
                              ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                              : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {u.isPro ? "PRO" : "GRATIS"}
                        </span>
                      </td>
                      <td className="py-3 font-mono text-[11px] text-[var(--text-muted)]">
                        {u.isPro
                          ? u.planExpiresAt
                            ? new Date(u.planExpiresAt).toLocaleDateString("es-AR")
                            : "Ilimitado"
                          : "—"}
                      </td>
                      <td className="py-3 font-mono text-[var(--text-secondary)]">
                        {u.portfoliosCount}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyUserId === u.id}
                            onClick={() => void handleUpdateUserPlan(u, "PRO", 30)}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[10.5px] font-medium text-[var(--text-primary)] hover:border-[var(--positive)]"
                          >
                            Pro 30d
                          </button>
                          <button
                            type="button"
                            disabled={busyUserId === u.id}
                            onClick={() => void handleUpdateUserPlan(u, "PRO", 365)}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[10.5px] font-medium text-[var(--text-primary)] hover:border-[var(--positive)]"
                          >
                            Pro 1 año
                          </button>
                          <button
                            type="button"
                            disabled={busyUserId === u.id}
                            onClick={() => void handleUpdateUserPlan(u, "PRO", 0)}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[10.5px] font-medium text-[var(--positive)] hover:border-[var(--positive)]"
                          >
                            Pro ∞
                          </button>
                          {u.role !== "ADMIN" && u.isPro && (
                            <button
                              type="button"
                              disabled={busyUserId === u.id}
                              onClick={() => void handleUpdateUserPlan(u, "FREE")}
                              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 text-[10.5px] font-medium text-[var(--negative)] hover:border-[var(--negative)]/40"
                            >
                              Gratis
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
      <div className="text-[11px] font-medium text-[var(--text-muted)]">{label}</div>
      <div
        className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
          positive ? "text-[var(--positive)]" : "text-[var(--text-primary)]"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
