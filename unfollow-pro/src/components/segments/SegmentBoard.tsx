"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  addProfilesAction, deleteSegmentAction, removeProfilesAction, setProfileStatusAction, updateNoteAction, updateSegmentAction,
} from "@/app/(app)/segmentos/actions";
import { csvFileName, rowsToCsv } from "@/lib/export/csv";
import { downloadText } from "@/lib/export/download";
import { profileUrl } from "@/lib/instagram/username";
import { EnqueueButtons, EnqueueNotice, type EnqueueResult } from "../EnqueueBar";
import { Badge, btn, input, nf } from "../ui";

type Status = "TO_REVIEW" | "TO_FOLLOW" | "FOLLOWED" | "DISCARDED";
export interface SegmentRow {
  id: string;
  username: string;
  status: Status;
  note: string;
  youFollow: boolean | null;
  followsYou: boolean | null;
}

const LABEL: Record<Status, string> = { TO_REVIEW: "A avaliar", TO_FOLLOW: "Seguir", FOLLOWED: "Já segui", DISCARDED: "Descartado" };
const TONE: Record<Status, "neutral" | "accent" | "green" | "red"> = { TO_REVIEW: "neutral", TO_FOLLOW: "accent", FOLLOWED: "green", DISCARDED: "red" };
const STATUSES = Object.keys(LABEL) as Status[];
const PAGE = 100;

interface Props {
  segment: { id: string; name: string; description: string };
  rows: SegmentRow[];
  hasImport: boolean;
}

export function SegmentBoard({ segment, rows, hasImport }: Props) {
  const [tab, setTab] = useState<Status | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<EnqueueResult | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: rows.length };
    for (const s of STATUSES) c[s] = 0;
    for (const r of rows) c[r.status]++;
    return c;
  }, [rows]);
  const filtered = useMemo(() => {
    const q = query.trim().replace(/^@/, "").toLowerCase();
    return rows.filter((r) => (tab === "ALL" || r.status === tab) && (!q || r.username.includes(q) || r.note.toLowerCase().includes(q)));
  }, [rows, tab, query]);
  const visible = filtered.slice(0, limit);
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id));

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string) {
    setMsg(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setMsg({ tone: "err", text: r.error ?? "Erro." });
      else {
        setSelected(new Set());
        if (okText) setMsg({ tone: "ok", text: okText });
      }
    });
  }

  function add(content: string, source: "MANUAL" | "CSV") {
    setMsg(null);
    start(async () => {
      const r = await addProfilesAction(segment.id, content, source);
      if (!r.ok) return setMsg({ tone: "err", text: r.error });
      const d = r.data!;
      const parts = [`${nf.format(d.added)} perfil(is) adicionado(s)`];
      if (d.alreadyInSegment) parts.push(`${nf.format(d.alreadyInSegment)} já estavam no segmento`);
      if (d.duplicates) parts.push(`${nf.format(d.duplicates)} repetido(s) ignorado(s)`);
      if (d.invalid.length) parts.push(`inválidos ignorados: ${d.invalid.slice(0, 5).join(", ")}${d.invalid.length > 5 ? "…" : ""}`);
      if (d.truncated) parts.push("limite do segmento atingido");
      setMsg({ tone: "ok", text: parts.join(" · ") + "." });
      if (source === "MANUAL") setText("");
    });
  }

  async function onFile(file: File) {
    if (file.size > 2_000_000) return setMsg({ tone: "err", text: "Arquivo grande demais (máx. 2 MB)." });
    if (!/\.(csv|txt)$/i.test(file.name)) return setMsg({ tone: "err", text: "Envie um arquivo .csv ou .txt." });
    add(await file.text(), "CSV");
  }

  function relation(r: SegmentRow) {
    if (r.youFollow === null) return null;
    return (
      <>
        {r.youFollow && <Badge tone="green">Você segue</Badge>}
        {r.followsYou && <Badge tone="accent">Segue você</Badge>}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-panel p-5">
        {editing ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              run(async () => {
                const r = await updateSegmentAction(segment.id, String(fd.get("name")), String(fd.get("description") ?? ""));
                if (r.ok) setEditing(false);
                return r;
              });
            }}
          >
            <input name="name" defaultValue={segment.name} required minLength={2} maxLength={60} className={input} />
            <input name="description" defaultValue={segment.description} maxLength={300} placeholder="Descrição" className={input} />
            <div className="flex gap-2">
              <button disabled={pending} className={btn.primary}>Salvar</button>
              <button type="button" onClick={() => setEditing(false)} className={btn.ghost}>Cancelar</button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{segment.name}</h1>
              {segment.description && <p className="mt-1 text-sm text-muted">{segment.description}</p>}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditing(true)} className={btn.secondary}>Editar</button>
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Excluir o segmento "${segment.name}" e todos os seus perfis?`)) start(() => deleteSegmentAction(segment.id));
                }}
                className={btn.danger}
              >
                Excluir
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-medium">Adicionar perfis</h2>
        <p className="mt-1 text-sm text-muted">
          Cole usernames ou links do Instagram (um por linha, ou separados por espaço/vírgula), ou importe um CSV/TXT — inclusive
          os exportados pelo UNFOLLOW PRO.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder={"@perfil_um\nhttps://www.instagram.com/perfil_dois/"}
          className={`${input} mt-3 font-mono`}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={pending || !text.trim()} onClick={() => add(text, "MANUAL")} className={btn.primary}>
            Adicionar
          </button>
          <button type="button" disabled={pending} onClick={() => fileRef.current?.click()} className={btn.secondary}>
            Importar CSV/TXT
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onFile(f);
            }}
          />
        </div>
      </div>

      {msg && (
        <p role="status" className={`rounded-xl px-4 py-3 text-sm ${msg.tone === "ok" ? "bg-accent-soft text-white/90" : "bg-red-500/10 text-red-200"}`}>
          {msg.text}
        </p>
      )}

      <section className="rounded-2xl border border-line bg-panel">
        <div className="flex flex-wrap gap-1 border-b border-line p-2">
          {(["ALL", ...STATUSES] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setSelected(new Set());
                setLimit(PAGE);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${tab === k ? "bg-accent-soft text-white" : "text-muted hover:text-white"}`}
            >
              {k === "ALL" ? "Todos" : LABEL[k]} <span className="ml-1 text-xs text-muted tabular-nums">{nf.format(counts[k])}</span>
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
            placeholder="Pesquisar username ou nota"
            aria-label="Pesquisar"
            className={`${input} sm:max-w-xs`}
          />
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            {selected.size > 0 ? (
              <>
                <span className="text-sm text-muted">{nf.format(selected.size)} selecionado(s)</span>
                <EnqueueButtons
                  usernames={rows.filter((r) => selected.has(r.id)).map((r) => r.username)}
                  types={["FOLLOW", "UNFOLLOW"]}
                  source="SEGMENT"
                  segmentId={segment.id}
                  onResult={(r) => {
                    setNotice(r);
                    if (r.ok) setSelected(new Set());
                  }}
                />
                <select
                  aria-label="Alterar status"
                  disabled={pending}
                  value=""
                  onChange={(e) => {
                    const s = e.target.value;
                    if (s) run(() => setProfileStatusAction(segment.id, [...selected], s));
                  }}
                  className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm"
                >
                  <option value="">Marcar como…</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{LABEL[s]}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Remover ${selected.size} perfil(is) do segmento?`)) run(() => removeProfilesAction(segment.id, [...selected]));
                  }}
                  className={btn.danger}
                >
                  Remover
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={filtered.length === 0}
                onClick={() =>
                  downloadText(
                    rowsToCsv(
                      ["username", "perfil", "status", "nota", "voce_segue", "segue_voce"],
                      filtered.map((r) => [
                        r.username,
                        profileUrl(r.username),
                        LABEL[r.status],
                        r.note,
                        r.youFollow === null ? "" : r.youFollow ? "sim" : "não",
                        r.followsYou === null ? "" : r.followsYou ? "sim" : "não",
                      ]),
                    ),
                    csvFileName(`segmento-${segment.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}`),
                  )
                }
                className={btn.secondary}
              >
                Exportar CSV ({nf.format(filtered.length)})
              </button>
            )}
          </div>
        </div>
        <EnqueueNotice result={notice} />
        {!hasImport && rows.length > 0 && (
          <p className="mx-4 mb-3 text-xs text-muted">Importe suas listas para ver se você já segue ou é seguido por estes perfis.</p>
        )}

        {filtered.length === 0 ? (
          <p className="px-4 pb-10 pt-6 text-center text-sm text-muted">
            {rows.length === 0 ? "Nenhum perfil neste segmento ainda." : "Nenhum perfil encontrado."}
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
                <li key={r.id} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${r.username}`}
                      checked={selected.has(r.id)}
                      onChange={() =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (n.has(r.id)) n.delete(r.id);
                          else n.add(r.id);
                          return n;
                        })
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <a href={profileUrl(r.username)} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-medium hover:text-accent">
                          @{r.username}
                        </a>
                        <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                        {relation(r)}
                      </div>
                      {r.note && noteFor !== r.id && <p className="mt-0.5 truncate text-xs text-muted">{r.note}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <select
                        aria-label={`Status de ${r.username}`}
                        value={r.status}
                        disabled={pending}
                        onChange={(e) => run(() => setProfileStatusAction(segment.id, [r.id], e.target.value))}
                        className="rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-xs"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{LABEL[s]}</option>
                        ))}
                      </select>
                      <button type="button" onClick={() => setNoteFor(noteFor === r.id ? null : r.id)} className={btn.ghost}>
                        Nota
                      </button>
                    </div>
                  </div>
                  {noteFor === r.id && (
                    <form
                      className="mt-2 flex gap-2 pl-7"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const note = String(new FormData(e.currentTarget).get("note") ?? "");
                        run(async () => {
                          const res = await updateNoteAction(segment.id, r.id, note);
                          if (res.ok) setNoteFor(null);
                          return res;
                        });
                      }}
                    >
                      <input name="note" defaultValue={r.note} maxLength={500} autoFocus placeholder="Anotação sobre o perfil" className={input} />
                      <button disabled={pending} className={btn.primary}>Salvar</button>
                    </form>
                  )}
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
    </div>
  );
}
