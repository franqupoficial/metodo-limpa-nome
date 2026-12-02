"use client";

import Link from "next/link";
import { useTransition } from "react";
import { cancelBatchAction } from "@/app/(app)/acoes/actions";
import type { BatchProgress } from "@/lib/actions/service";
import { btn, dateTime, nf } from "./ui";

const TYPE = { FOLLOW: "Seguir", UNFOLLOW: "Deixar de seguir" } as const;
const SOURCE = { REVIEW: "revisão", RELATIONSHIPS: "relacionamentos", SEGMENT: "segmento", MANUAL: "manual" } as const;

export function BatchList({ batches }: { batches: BatchProgress[] }) {
  const [pending, start] = useTransition();
  if (!batches.length) return null;
  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <h2 className="font-medium">Lotes</h2>
      <ul className="mt-3 space-y-3">
        {batches.map((b) => {
          const done = b.executed + b.confirmed;
          const pct = (n: number) => `${b.total ? (n / b.total) * 100 : 0}%`;
          return (
            <li key={b.id} className="rounded-xl bg-panel-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <Link href={`/acoes/lotes/${b.id}`} className="hover:text-accent">
                  {TYPE[b.type]} · {nf.format(b.total)} perfil(is){" "}
                  <span className="text-muted">
                    · {SOURCE[b.source]} · criado {dateTime.format(b.createdAt)}
                    {b.completedAt ? ` · concluído ${dateTime.format(b.completedAt)}` : " · em andamento"}
                  </span>
                </Link>
                {b.pending > 0 && (
                  <button type="button" disabled={pending} onClick={() => start(async () => { await cancelBatchAction(b.id); })} className={btn.ghost}>
                    Cancelar pendentes
                  </button>
                )}
              </div>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/5" aria-label={`Progresso do lote: ${done} de ${b.total}`}>
                <div className="bg-emerald-400" style={{ width: pct(b.confirmed) }} />
                <div className="bg-accent" style={{ width: pct(b.executed) }} />
                <div className="bg-red-400" style={{ width: pct(b.failed) }} />
                <div className="bg-white/20" style={{ width: pct(b.cancelled) }} />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {nf.format(b.processed)}/{nf.format(b.total)} processada(s) · {nf.format(b.pending)} pendente(s) · {nf.format(b.executed)} aguardando confirmação · {nf.format(b.confirmed)} confirmada(s) ·{" "}
                {nf.format(b.failed)} falha(s) · {nf.format(b.cancelled)} cancelada(s)
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
