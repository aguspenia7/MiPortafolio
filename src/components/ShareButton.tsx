"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Link2, MessageCircle, Share2 } from "lucide-react";

interface ShareButtonProps {
  title: string;
  text: string;
  url: string;
  compact?: boolean;
}

export function ShareButton({ title, text, url, compact = false }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`Compartir ${title}`}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] ${
          compact ? "h-8 px-2.5 text-[11px]" : "h-9 px-3 text-xs"
        }`}
      >
        <Share2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
        Compartir
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-1.5 shadow-xl">
          <div className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Compartir
          </div>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
          >
            <MessageCircle className="h-4 w-4 text-emerald-500" />
            WhatsApp
          </a>

          <a
            href={twitterUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5 text-[var(--text-primary)]" aria-hidden="true">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            Publicar en X
          </a>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[var(--positive)]" />
                <span className="text-[var(--positive)]">¡Copiado!</span>
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4 text-[var(--text-secondary)]" />
                Copiar link y resumen
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
