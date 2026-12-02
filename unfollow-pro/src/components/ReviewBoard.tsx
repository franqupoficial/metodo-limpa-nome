"use client";

import { useMemo, useState, useTransition } from "react";
import { setReviewStatusAction } from "@/app/(app)/resultados/actions";
import { csvFileName, rowsToCsv } from "@/lib/export/csv";
import { downloadText } from "@/lib/export/download";
import { profileUrl } from "@/lib/instagram/username";
import { EnqueueButtons, EnqueueNotice, type EnqueueResult } from "./EnqueueBar";
import { Badge, btn, dateOnly, input, nf } from "./ui";

type Status = "PENDING" | "KEEP" | "UNFOLLOWED";
export interface ReviewRow {
  id: string;
  username: string;
  status: Status;
  followedAt: Date | null;
}

const LABEL: Record<Status, string> = { PENDING: "Pendente", KEEP: "Manter", UNFOLLOWED: "Deixei de seguir" };
const TONE: Record<Status, "neutral" | "green" | "accent"> = { PENDING: "neutral", KEEP: "green", UNFOLLOWED: "accent" };
const TABS: Array<{ key: Status | "ALL"; label: string }> = [
  { key: "PENDING", label: "Pendentes" },
  { key: "KEEP", label: "Manter" },
  { key: "UNFOLLOWED", label: "Deixei de seguir" },
  { key: "ALL", label: "Todos" },
];
const PAGE = 100;

export function ReviewBoard({ initial }: { initial: ReviewRow[] }) {
  const [rows, setRows] = useState(initial);
  const [tab, setTab] = useState<Status | "ALL">("PENDING");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<EnqueueResult | null>(null);
  const [pending, start] = useTransition();

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: rows.length, PENDING: 0, KEEP: 0, UNFOLLOWED: 0 };
    for (const r of rows) c[r.status]++;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().replace(/^@/, "").toLowerCase();
    return rows.filter((r) => (tab === "ALL" || r.status === tab) && (!q || r.username.includes(q)));
  }, [rows, tab, query]);
  const visible = filtered.slice(0, limit);
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id));

  function apply(ids: string[], status: Status) {
    if (!ids.length) return;
    setError(null);
    start(async () => {
      const res = await setReviewStatusAction(ids, status);
      if (!res.ok) return setError(res.error ?? "Erro ao salvar.");
      const set = new Set(ids);
      setRows((rs) => rs.map((r) => (set.has(r.id) ? { ...r, status } : r)));
      setSelected(new Set());
    });
  }

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function exportCsv() {
    downloadText(
      rowsToCsv(
        ["username", "perfil", "seguindo_desde", "status"],
        filtered.map((r) => [r.username, profileUrl(r.username), r.followedAt ? dateOnly.format(r.followedAt) : "", LABEL[r.status]]),
      ),
      csvFileName("nao-seguem-de-volta"),
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap gap-1 border-b border-line p-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              setSelected(new Set());
              setLimit(PAGE);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${tab === t.key ? "bg-accent-soft text-white" : "text-muted hover:text-white"}`}
          >
            {t.label} <span className="ml-1 tabular-nums text-xs text-muted">{nf.format(counts[t.key])}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          placeholder="Pesquisar @username"
          aria-label="Pesquisar username"
          className={`${input} sm:max-w-xs`}
        />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {selected.size > 0 ? (
            <>
              <span className="text-sm text-muted">{nf.format(selected.size)} selecionado(s)</span>
              <EnqueueButtons
                usernames={rows.filter((r) => selected.has(r.id)).map((r) => r.username)}
                types={["UNFOLLOW"]}
                source="REVIEW"
                onResult={(r) => {
                  setNotice(r);
                  if (r.ok) setSelected(new Set());
                }}
              />
              <button type="button" disabled={pending} onClick={() => apply([...selected], "UNFOLLOWED")} className={btn.secondary}>
                Deixei de seguir
              </button>
              <button type="button" disabled={pending} onClick={() => apply([...selected], "KEEP")} className={btn.secondary}>
                Manter
              </button>
              <button type="button" disabled={pending} onClick={() => apply([...selected], "PENDING")} className={btn.ghost}>
                Voltar a pendente
              </button>
            </>
          ) : (
            <button type="button" disabled={filtered.length === 0} onClick={exportCsv} className={btn.secondary}>
              Exportar CSV ({nf.format(filtered.length)})
            </button>
          )}
        </div>
      </div>
      {error && <p className="mx-4 mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
      <EnqueueNotice result={notice} />

      {filtered.length === 0 ? (
        <p className="px-4 pb-10 pt-6 text-center text-sm text-muted">
          {query.trim() ? `Nenhum perfil encontrado para “${query.trim()}”.` : "Nenhum perfil nesta categoria."}
        </p>
      ) : (
        <>
          <div className="flex items-center gap-3 border-y border-line bg-panel-2/50 px-4 py-2 text-xs text-muted">
            <input
              type="checkbox"
              aria-label="Selecionar todos visíveis"
              checked={allVisibleSelected}
              onChange={() =>
                setSelected((s) => {
                  const n = new Set(s);
                  visible.forEach((r) => (allVisibleSelected ? n.delete(r.id) : n.add(r.id)));
                  return n;
                })
              }
            />
            Selecionar todos visíveis
          </div>
          <ul className="divide-y divide-line">
            {visible.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <input type="checkbox" aria-label={`Selecionar ${r.username}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={profileUrl(r.username)} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-medium hover:text-accent">
                      @{r.username}
                    </a>
                    <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                  </div>
                  {r.followedAt && <p className="text-xs text-muted">Você segue desde {dateOnly.format(r.followedAt)}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <a href={profileUrl(r.username)} target="_blank" rel="noopener noreferrer" className={`${btn.ghost} hidden sm:inline-flex`}>
                    Abrir perfil
                  </a>
                  {r.status !== "UNFOLLOWED" && (
                    <button type="button" disabled={pending} onClick={() => apply([r.id], "UNFOLLOWED")} className={btn.ghost} title="Registrar que você deixou de seguir no Instagram">
                      Deixei de seguir
                    </button>
                  )}
                  {r.status !== "KEEP" && (
                    <button type="button" disabled={pending} onClick={() => apply([r.id], "KEEP")} className={btn.ghost}>
                      Manter
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {filtered.length > visible.length && (
            <div className="p-4 text-center">
              <button type="button" onClick={() => setLimit((l) => l + PAGE)} className={btn.secondary}>
                Mostrar mais ({nf.format(filtered.length - visible.length)})
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
