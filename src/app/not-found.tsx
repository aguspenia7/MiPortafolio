import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center text-[var(--text-primary)]">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0b0d10] text-white shadow-sm ring-1 ring-white/10">
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" aria-hidden="true">
          <polyline
            points="5 15 9.5 10.5 13 13 18.5 7.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="7.5" r="1.8" fill="#22c55e" />
        </svg>
      </div>

      <p className="mt-5 font-mono text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
        Error 404
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        Página no encontrada
      </h1>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        La ruta que buscás no existe o fue movida. Volvé al panel principal para seguir tus
        carteras y oportunidades reales.
      </p>

      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
      >
        Volver a MiPortafolio
      </Link>
    </div>
  );
}
