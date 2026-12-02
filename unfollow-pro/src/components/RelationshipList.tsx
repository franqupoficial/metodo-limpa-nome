"use client";

import { useMemo, useState, useTransition } from "react";
import { addProfilesAction } from "@/app/(app)/segmentos/actions";
import { csvFileName, rowsToCsv } from "@/lib/export/csv";
import { downloadText } from "@/lib/export/download";
import { profileUrl } from "@/lib/instagram/username";
import { EnqueueButtons, EnqueueNotice, type EnqueueResult } from "./EnqueueBar";
import { Badge, btn, input, nf } from "./ui";

const PAGE = 100;

interface Props {
  usernames: string[];
  types: Array<"FOLLOW" | "UNFOLLOW">;
  queued: Record<string, "FOLLOW" | "UNFOLLOW">;
  segments: Array<{ id: string; name: string }>;
  exportName: string;
}

export function RelationshipList({ usernames, types, queued, segments, exportName }: Props) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [segMsg, setSegMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<EnqueueResult | null>(null);
  const [pending, start] = useTransition();
  const filtered = useMemo(() => {
    const q = query.trim().replace(/^@/, "").toLowerCase();
    return q ? usernames.filter((u) => u.includes(q)) : usernames;
  }, [usernames, query]);
  const visible = filtered.slice(0, limit);
  const allSel = visible.length > 0 && visible.every((u) => selected.has(u));

  function addToSegment(segmentId: string) {
    setSegMsg(null);
    start(async () => {
      const r = await addProfilesAction(segmentId, [...selected].join("\n"), "MANUAL");
      setSegMsg(r.ok ? `${r.data!.added} adicionado(s) ao segmento${r.data!.alreadyInSegment ? `, ${r.data!.alreadyInSegment} já estavam` : ""}.` : r.error);
    });
  }

  return (
    <section className="rounded-2xl border border-line bg-panel">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }}
          placeholder="Pesquisar @username"
          aria-label="Pesquisar username"
          className={`${input} sm:max-w-xs`}
        />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {selected.size > 0 ? (
            <>
              <span className="text-sm text-muted">{nf.format(selected.size)} selecionado(s)</span>
              <EnqueueButtons
                usernames={[...selected]}
                types={types}
                source="RELATIONSHIPS"
                onResult={(r) => {
                  setNotice(r);
                  if (r.ok) setSelected(new Set());
                }}
              />
              {segments.length > 0 && (
                <select
                  aria-label="Adicionar a segmento"
                  value=""
                  disabled={pending}
                  onChange={(e) => e.target.value && addToSegment(e.target.value)}
                  className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm"
                >
                  <option value="">Adicionar a segmento…</option>
                  {segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
              {segMsg && <span className="basis-full text-right text-xs text-white/80">{segMsg}</span>}
            </>
          ) : (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => downloadText(rowsToCsv(["username", "perfil"], filtered.map((u) => [u, profileUrl(u)])), csvFileName(exportName))}
              className={btn.secondary}
            >
              Exportar CSV ({nf.format(filtered.length)})
            </button>
          )}
        </div>
      </div>
      <EnqueueNotice result={notice} />
      {filtered.length === 0 ? (
        <p className="px-4 pb-10 pt-4 text-center text-sm text-muted">{query.trim() ? "Nenhum perfil encontrado." : "Nenhum perfil nesta categoria."}</p>
      ) : (
        <>
          <label className="flex items-center gap-3 border-y border-line bg-panel-2/50 px-4 py-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={allSel}
              onChange={() => setSelected((s) => { const n = new Set(s); visible.forEach((u) => (allSel ? n.delete(u) : n.add(u))); return n; })}
            />
            Selecionar todos visíveis
          </label>
          <ul className="divide-y divide-line">
            {visible.map((u) => (
              <li key={u} className="flex items-center gap-3 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label={`Selecionar ${u}`}
                  checked={selected.has(u)}
                  onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(u)) n.delete(u); else n.add(u); return n; })}
                />
                <a href={profileUrl(u)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium hover:text-accent">
                  @{u}
                </a>
                {queued[u] && <Badge tone="accent">Na fila: {queued[u] === "FOLLOW" ? "seguir" : "deixar de seguir"}</Badge>}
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
