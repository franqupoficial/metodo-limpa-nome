"use client";

import { useMemo, useState } from "react";
import { filterProfiles } from "@/lib/analysis/compare";
import { csvFileName, formatDate, profilesToCsv } from "@/lib/export/csv";
import type { Profile } from "@/lib/instagram/types";

const PAGE = 100;
const nf = new Intl.NumberFormat("pt-BR");

function download(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ResultsList({ profiles }: { profiles: Profile[] }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const filtered = useMemo(() => filterProfiles(profiles, query), [profiles, query]);
  const visible = filtered.slice(0, limit);
  const searching = query.trim().length > 0;

  return (
    <section className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Não seguem você de volta</h2>
          <p className="text-sm text-muted">
            {searching
              ? `${nf.format(filtered.length)} de ${nf.format(profiles.length)} perfis`
              : `${nf.format(profiles.length)} perfis`}
          </p>
        </div>
        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() => download(profilesToCsv(filtered), csvFileName())}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-accent/50 px-4 py-2 text-sm font-medium text-accent transition hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M12 4v12m0 0 4-4m-4 4-4-4M4 20h16" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {searching ? "Exportar filtrados (CSV)" : "Exportar CSV"}
        </button>
      </div>

      <label className="mt-5 block">
        <span className="sr-only">Pesquisar username</span>
        <div className="flex items-center gap-2 rounded-xl border border-line bg-ink px-3 focus-within:border-accent">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Pesquisar @username"
            autoComplete="off"
            spellCheck={false}
            className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted"
          />
        </div>
      </label>

      {profiles.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Todos que você segue também seguem você de volta.</p>
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Nenhum perfil encontrado para “{query.trim()}”.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {visible.map((p) => (
            <li key={p.username} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-panel-2 text-sm font-semibold uppercase text-white/80">
                  {p.username.replace(/[._]/g, "").charAt(0) || "@"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">@{p.username}</p>
                  {p.timestamp && (
                    <p className="text-xs text-muted">Você segue desde {formatDate(p.timestamp)}</p>
                  )}
                </div>
              </div>
              <a
                href={p.href}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs text-white/80 transition hover:border-accent hover:text-white"
              >
                Ver perfil
              </a>
            </li>
          ))}
        </ul>
      )}

      {filtered.length > visible.length && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE)}
            className="rounded-full border border-line px-4 py-2 text-sm text-white/80 hover:border-accent hover:text-white"
          >
            Mostrar mais ({nf.format(filtered.length - visible.length)} restantes)
          </button>
        </div>
      )}
    </section>
  );
}
