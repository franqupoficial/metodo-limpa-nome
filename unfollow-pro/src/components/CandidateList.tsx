"use client";

import { useMemo, useState } from "react";
import { profileUrl } from "@/lib/instagram/username";
import { EnqueueButtons, EnqueueNotice, type EnqueueResult } from "./EnqueueBar";
import { Badge, btn, dateOnly, input, nf } from "./ui";

type Status = "PENDING" | "RUNNING" | "AWAITING_CONFIRMATION" | "CONFIRMED" | "NOT_CONFIRMED" | "FAILED" | "CANCELLED";
export interface CandidateRow {
  username: string;
  followedAt: Date | null;
  keep: boolean;
  lastAction: { type: "FOLLOW" | "UNFOLLOW"; status: Status; updatedAt: Date } | null;
  inQueue: boolean;
  locked: boolean;
}

const STATUS: Record<Status, string> = {
  PENDING: "na fila", RUNNING: "em execução", AWAITING_CONFIRMATION: "aguardando confirmação", CONFIRMED: "confirmada",
  NOT_CONFIRMED: "não confirmada", FAILED: "falhou", CANCELLED: "cancelada",
};
const TYPE = { FOLLOW: "Seguir", UNFOLLOW: "Deixar de seguir" };
type Filter = "all" | "new" | "queued" | "processed";
type Sort = "az" | "za" | "oldest" | "newest";
const PAGE = 100;

export function CandidateList({ type, rows }: { type: "FOLLOW" | "UNFOLLOW"; rows: CandidateRow[] }) {
  const [filter, setFilter] = useState<Filter>("new");
  const [hideKeep, setHideKeep] = useState(true);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("az");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [notice, setNotice] = useState<EnqueueResult | null>(null);

  const isProcessed = (r: CandidateRow) => !!r.lastAction && !r.inQueue;
  const counts = useMemo(
    () => ({
      all: rows.length,
      new: rows.filter((r) => !r.lastAction).length,
      queued: rows.filter((r) => r.inQueue).length,
      processed: rows.filter(isProcessed).length,
    }),
    [rows],
  );
  const list = useMemo(() => {
    const q = query.trim().replace(/^@/, "").toLowerCase();
    const out = rows.filter((r) => {
      if (hideKeep && r.keep) return false;
      if (filter === "new" && r.lastAction) return false;
      if (filter === "queued" && !r.inQueue) return false;
      if (filter === "processed" && !isProcessed(r)) return false;
      return !q || r.username.includes(q);
    });
    const t = (r: CandidateRow) => r.followedAt?.getTime() ?? (sort === "oldest" ? Infinity : -Infinity);
    out.sort((a, b) =>
      sort === "az" ? (a.username < b.username ? -1 : 1)
      : sort === "za" ? (a.username < b.username ? 1 : -1)
      : sort === "oldest" ? t(a) - t(b)
      : t(b) - t(a),
    );
    return out;
  }, [rows, filter, hideKeep, query, sort]);
  const visible = list.slice(0, limit);
  const selectable = visible.filter((r) => !r.locked);
  const allSel = selectable.length > 0 && selectable.every((r) => selected.has(r.username));

  const FILTERS: Array<[Filter, string]> = [
    ["new", "Não processados"],
    ["queued", "Na fila"],
    ["processed", "Já processados"],
    ["all", "Todos"],
  ];

  return (
    <section id="selecionar" className="rounded-2xl border border-line bg-panel">
      <div className="border-b border-line p-4">
        <h2 className="font-medium">{type === "FOLLOW" ? "Seguem você e você não segue de volta" : "Você segue e não seguem você de volta"}</h2>
        <div className="mt-3 flex flex-wrap gap-1">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => { setFilter(k); setSelected(new Set()); setLimit(PAGE); }}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${filter === k ? "bg-accent-soft text-white" : "text-muted hover:text-white"}`}
            >
              {label} <span className="ml-1 text-xs text-muted tabular-nums">{nf.format(counts[k])}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }}
          placeholder="Buscar @usuário"
          aria-label="Buscar usuário"
          className={`${input} lg:max-w-xs`}
        />
        <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-lg border border-line bg-panel-2 px-3 py-2.5 text-sm">
          <option value="az">Usuário A–Z</option>
          <option value="za">Usuário Z–A</option>
          {type === "UNFOLLOW" && <option value="oldest">Seguindo há mais tempo</option>}
          {type === "UNFOLLOW" && <option value="newest">Seguindo há menos tempo</option>}
        </select>
        {type === "UNFOLLOW" && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={hideKeep} onChange={(e) => setHideKeep(e.target.checked)} />
            Ocultar marcados como “Manter”
          </label>
        )}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {selected.size > 0 && <span className="text-sm text-muted">{nf.format(selected.size)} selecionado(s)</span>}
          <EnqueueButtons
            usernames={[...selected]}
            types={[type]}
            source="RELATIONSHIPS"
            onResult={(r) => { setNotice(r); if (r.ok) setSelected(new Set()); }}
          />
        </div>
      </div>
      <EnqueueNotice result={notice} />
      {list.length === 0 ? (
        <p className="px-4 pb-10 pt-4 text-center text-sm text-muted">{query.trim() ? "Nenhum perfil encontrado." : "Nenhum perfil neste filtro."}</p>
      ) : (
        <>
          <label className="flex items-center gap-3 border-y border-line bg-panel-2/50 px-4 py-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={allSel}
              onChange={() => setSelected((s) => { const n = new Set(s); selectable.forEach((r) => (allSel ? n.delete(r.username) : n.add(r.username))); return n; })}
            />
            Selecionar todos visíveis (exceto os que já têm ação em andamento)
          </label>
          <ul className="divide-y divide-line">
            {visible.map((r) => (
              <li key={r.username} className="flex items-center gap-3 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label={`Selecionar ${r.username}`}
                  disabled={r.locked}
                  checked={selected.has(r.username)}
                  onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(r.username)) n.delete(r.username); else n.add(r.username); return n; })}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={profileUrl(r.username)} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-medium hover:text-accent">
                      @{r.username}
                    </a>
                    {r.keep && <Badge tone="green">Manter</Badge>}
                    {r.lastAction && (
                      <Badge tone={r.inQueue ? "accent" : r.lastAction.status === "CONFIRMED" ? "green" : r.lastAction.status === "CANCELLED" ? "neutral" : "amber"}>
                        {TYPE[r.lastAction.type]}: {STATUS[r.lastAction.status]}
                      </Badge>
                    )}
                  </div>
                  {r.followedAt && <p className="text-xs text-muted">Você segue desde {dateOnly.format(r.followedAt)}</p>}
                </div>
              </li>
            ))}
          </ul>
          {list.length > visible.length && (
            <div className="p-4 text-center">
              <button type="button" onClick={() => setLimit((l) => l + PAGE)} className={btn.secondary}>
                Mostrar mais ({nf.format(list.length - visible.length)})
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
