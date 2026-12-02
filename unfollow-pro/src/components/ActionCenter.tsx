"use client";

import { useMemo, useState, useTransition } from "react";
import {
  cancelActionsAction, completeAction, retryActionsAction, setPausedAction, skipActionAction,
} from "@/app/(app)/acoes/actions";
import { profileUrl } from "@/lib/instagram/username";
import { Badge, btn, dateTime, input, nf } from "./ui";

type Status = "PENDING" | "RUNNING" | "AWAITING_CONFIRMATION" | "CONFIRMED" | "NOT_CONFIRMED" | "FAILED" | "CANCELLED";
export interface ActionRow {
  id: string;
  type: "FOLLOW" | "UNFOLLOW";
  username: string;
  status: Status;
  mode: "MANUAL" | "AUTOMATIC";
  lastError: string | null;
  updatedAt: Date;
  events: Array<{ id: string; kind: string; message: string; createdAt: Date }>;
}

const STATUS_LABEL: Record<Status, string> = {
  PENDING: "Pendente", RUNNING: "Em execução", AWAITING_CONFIRMATION: "Aguardando confirmação", CONFIRMED: "Confirmada",
  NOT_CONFIRMED: "Não confirmada", FAILED: "Falhou", CANCELLED: "Cancelada",
};
const TONE: Record<Status, "neutral" | "accent" | "green" | "amber" | "red"> = {
  PENDING: "neutral", RUNNING: "accent", AWAITING_CONFIRMATION: "accent", CONFIRMED: "green", NOT_CONFIRMED: "amber", FAILED: "red", CANCELLED: "neutral",
};
const TABS: Array<{ key: string; label: string; statuses: Status[] }> = [
  { key: "queue", label: "Fila", statuses: ["PENDING", "RUNNING"] },
  { key: "awaiting", label: "Aguardando confirmação", statuses: ["AWAITING_CONFIRMATION"] },
  { key: "confirmed", label: "Confirmadas", statuses: ["CONFIRMED"] },
  { key: "problems", label: "Falhas", statuses: ["FAILED", "NOT_CONFIRMED"] },
  { key: "cancelled", label: "Canceladas", statuses: ["CANCELLED"] },
];
const TYPE_LABEL = { FOLLOW: "Seguir", UNFOLLOW: "Deixar de seguir" };

export function ActionCenter({ rows, paused, next }: { rows: ActionRow[]; paused: boolean; next: ActionRow | null }) {
  const [tab, setTab] = useState("queue");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [failing, setFailing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const current = TABS.find((t) => t.key === tab)!;
  const list = useMemo(() => rows.filter((r) => current.statuses.includes(r.status)), [rows, current]);
  const counts = Object.fromEntries(TABS.map((t) => [t.key, rows.filter((r) => t.statuses.includes(r.status)).length]));

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Erro.");
      setSelected(new Set());
      setFailing(false);
      setReason("");
    });
  }

  const canCancel = tab === "queue";
  const canRetry = tab === "problems" || tab === "cancelled";

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-medium">Execução assistida</h2>
            <p className="mt-1 text-sm text-muted">
              Abra o perfil, execute a ação no Instagram e registre o resultado. A próxima importação confirma cada ação.
            </p>
          </div>
          <button type="button" disabled={pending} onClick={() => run(() => setPausedAction(!paused))} className={paused ? btn.primary : btn.secondary}>
            {paused ? "Retomar fila" : "Pausar fila"}
          </button>
        </div>

        {paused ? (
          <p className="mt-4 rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100">Fila pausada. Nenhuma ação será apresentada ou executada até você retomar.</p>
        ) : next ? (
          <div className="mt-4 rounded-xl border border-accent/40 bg-accent-soft p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-accent">Próxima ação · {nf.format(counts.queue)} na fila</p>
                <p className="mt-1 text-xl font-semibold">
                  {TYPE_LABEL[next.type]} <span className="text-white">@{next.username}</span>
                </p>
              </div>
              <a
                href={profileUrl(next.username)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpened(next.id)}
                className={btn.primary}
              >
                Abrir perfil no Instagram
              </a>
            </div>
            {failing ? (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Motivo (ex.: perfil privado, conta inexistente)" className={input} autoFocus />
                <button type="button" disabled={pending} onClick={() => run(() => completeAction(next.id, "failed", reason))} className={btn.danger}>
                  Registrar falha
                </button>
                <button type="button" onClick={() => setFailing(false)} className={btn.ghost}>
                  Voltar
                </button>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pending || opened !== next.id}
                  title={opened !== next.id ? "Abra o perfil antes de registrar" : undefined}
                  onClick={() => run(() => completeAction(next.id, "done"))}
                  className={btn.primary}
                >
                  {next.type === "FOLLOW" ? "Segui" : "Deixei de seguir"}
                </button>
                <button type="button" disabled={pending} onClick={() => setFailing(true)} className={btn.secondary}>
                  Não foi possível
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => skipActionAction(next.id))} className={btn.ghost}>
                  Adiar
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => cancelActionsAction([next.id]))} className={btn.ghost}>
                  Cancelar
                </button>
              </div>
            )}
            <p className="mt-3 text-xs text-muted">
              Respeite os limites do Instagram: se aparecer qualquer aviso ou verificação, pause a fila e continue mais tarde.
            </p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">Nenhuma ação pendente. Selecione perfis em Relacionamentos, Não seguem de volta ou Segmentos.</p>
        )}
      </section>

      {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      <section className="rounded-2xl border border-line bg-panel">
        <div className="flex flex-wrap gap-1 border-b border-line p-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setTab(t.key); setSelected(new Set()); }}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${tab === t.key ? "bg-accent-soft text-white" : "text-muted hover:text-white"}`}
            >
              {t.label} <span className="ml-1 text-xs text-muted tabular-nums">{nf.format(counts[t.key])}</span>
            </button>
          ))}
        </div>
        {(canCancel || canRetry) && list.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-sm">
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={list.length > 0 && list.every((r) => selected.has(r.id))}
                onChange={(e) => setSelected(e.target.checked ? new Set(list.filter((r) => r.status !== "RUNNING").map((r) => r.id)) : new Set())}
              />
              Selecionar todos
            </label>
            <div className="flex gap-2">
              {canCancel && (
                <button type="button" disabled={pending || selected.size === 0} onClick={() => run(() => cancelActionsAction([...selected]))} className={btn.secondary}>
                  Cancelar selecionadas
                </button>
              )}
              {canRetry && (
                <button type="button" disabled={pending || selected.size === 0} onClick={() => run(() => retryActionsAction([...selected]))} className={btn.secondary}>
                  Recolocar na fila
                </button>
              )}
            </div>
          </div>
        )}
        {list.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">Nenhuma ação aqui.</p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  {(canCancel || canRetry) && (
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${r.username}`}
                      disabled={r.status === "RUNNING"}
                      checked={selected.has(r.id)}
                      onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted">{TYPE_LABEL[r.type]}</span>
                      <a href={profileUrl(r.username)} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-medium hover:text-accent">
                        @{r.username}
                      </a>
                      <Badge tone={TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                      {r.mode === "AUTOMATIC" && <Badge tone="accent">Automática</Badge>}
                    </div>
                    {r.lastError && <p className="mt-0.5 text-xs text-red-300">{r.lastError}</p>}
                  </div>
                  <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className={btn.ghost}>
                    {open === r.id ? "Ocultar" : "Histórico"}
                  </button>
                </div>
                {open === r.id && (
                  <ol className="mt-2 space-y-1 border-l border-line pl-4 text-xs text-muted">
                    {r.events.map((e) => (
                      <li key={e.id}>
                        <span className="tabular-nums text-white/60">{dateTime.format(e.createdAt)}</span> — {e.message}
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
