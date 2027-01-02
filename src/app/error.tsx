"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center text-[var(--text-primary)]">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--negative)]/25 bg-[var(--negative-soft)] text-[var(--negative)]">
        <AlertTriangle className="h-6 w-6" />
      </div>

      <h1 className="mt-5 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        Ocurrió un error inesperado
      </h1>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        No pudimos mostrar esta sección en este momento. Podés reintentar cargar los datos o
        volver al inicio de MiPortafolio.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reintentar
        </button>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
        >
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
